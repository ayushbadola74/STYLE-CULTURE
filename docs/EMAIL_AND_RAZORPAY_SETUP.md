# STYLE CULTURE — Email, Razorpay TEST Mode & Security Setup

This guide documents the exact backend environment variables required for Razorpay TEST mode payments, transactional SMTP email notifications, optional distributed rate limiting (Upstash Redis), and cron-based email retries.

> **Security rule:** Never prefix backend secrets with `VITE_`. Never commit `.env` files, API secrets, SMTP passwords, or webhook secrets to Git.

---

## 1. Razorpay (TEST MODE Only)

Set these **backend** variables in Vercel Production (and local `backend/.env` when testing locally):

```env
RAZORPAY_MODE=test
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxxx
RAZORPAY_KEY_SECRET=your_razorpay_test_key_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_signing_secret
```

### Where to get them
1. Sign in to the [Razorpay Dashboard](https://dashboard.razorpay.com/) and ensure the top toggle is set to **Test Mode**.
2. Go to **Account & Settings → API Keys → Generate Test Key**. Copy:
   - **Key ID** (`rzp_test_...`) → `RAZORPAY_KEY_ID`
   - **Key Secret** → `RAZORPAY_KEY_SECRET` (shown once; store only in Vercel Secret / local `.env`)
3. Go to **Account & Settings → Webhooks → Add New Webhook**:
   - **Webhook URL:** `https://styleculture.vercel.app/api/payments/webhook`
   - **Secret:** choose a strong random string → `RAZORPAY_WEBHOOK_SECRET`
   - **Active Events:** enable `payment.captured` and `payment.failed`

### How verification works
- `GET /api/payments/config` exposes only `configured`, `mode`, and the public `key_id` — never `RAZORPAY_KEY_SECRET`.
- `POST /api/payments/verify` verifies the HMAC-SHA256 Checkout signature **and** fetches the authoritative payment from Razorpay to confirm amount, currency, and `order_id`.
- `POST /api/payments/webhook` verifies `X-Razorpay-Signature` against the **raw request body**, records every event in `webhook_events`, ignores duplicate `X-Razorpay-Event-Id` deliveries, rejects mismatched amounts (`400`), ignores out-of-order `payment.failed` events after `paid`, and flags late captures on cancelled orders as `late_capture_review` without silently resurrecting inventory.

> Keep `RAZORPAY_MODE=test` until full live KYC approval and explicit go-live authorization.

---

## 2. Transactional SMTP Email Notifications

Set these **backend** variables (keep local and production credentials separate):

```env
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your_smtp_username
SMTP_PASSWORD=your_smtp_password_or_app_key
EMAIL_FROM="STYLE CULTURE <no-reply@yourdomain.com>"
```

### Common providers (port 587 STARTTLS)
| Provider | `SMTP_HOST` | `SMTP_PORT` | `SMTP_USER` | `SMTP_PASSWORD` |
| --- | --- | --- | --- | --- |
| **Brevo** | `smtp-relay.brevo.com` | `587` | Brevo SMTP login | Brevo SMTP key |
| **Resend SMTP** | `smtp.resend.com` | `587` | `resend` | Resend API key (`re_...`) |
| **Postmark** | `smtp.postmarkapp.com` | `587` | Server API Token | Server API Token |
| **Gmail (dev only)** | `smtp.gmail.com` | `587` | Full Gmail address | 16-char App Password |

### Notes
- When SMTP is unset, notifications are still saved in PostgreSQL with `delivery_status='pending_email_config'` — STYLE CULTURE never claims an email was sent when SMTP is unconfigured.
- When SMTP is configured, emails are sent as multipart **responsive HTML (ivory/charcoal editorial layout) + plain-text fallback** for: welcome, order received/confirmed, payment succeeded/failed, shipped, out for delivery, delivered, cancelled, and return updates.
- Duplicate events are suppressed using `notifications.dedupe_key`.

---

## 3. Serverless-Safe Retry Processing (`CRON_SECRET`)

Vercel serverless functions cannot rely on in-process background threads after returning an HTTP response. Retriable (`failure_type='temporary'`, `retry_count < max_retries`) notifications are processed synchronously by either:

- **Admin endpoint:** `POST /api/admin/notifications/retry` (requires verified admin JWT)
- **Scheduled Cron endpoint:** `POST /api/internal/notifications/retry` (requires `Authorization: Bearer <CRON_SECRET>`)

Optional variable:
```env
CRON_SECRET=generate_a_long_random_secret_here
```

---

## 4. Optional Distributed Rate Limiting (Upstash Redis)

In serverless deployments, the default in-memory rate limiter is per-instance (best-effort). To enforce global rate limits across all Vercel instances, configure an Upstash Redis database and set:

```env
UPSTASH_REDIS_REST_URL=https://xxxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=your_upstash_rest_token
```

If omitted (or transiently unreachable), the backend automatically falls back to the in-memory sliding-window limiter.

---

## 5. Health & Read-Only Reconciliation

- **Public readiness (safe booleans only):** `GET /api/health/readiness`
- **Admin operational metrics:** `GET /api/admin/health/operations` (admin JWT required)
- **Read-only CLI reconciliation:**
  ```bash
  cd backend
  python scripts/reconcile_orders_inventory.py --stale-minutes 60
  python scripts/reconcile_orders_inventory.py --json
  ```
  Exits `0` when clean and `2` when discrepancies require manual review. Never mutates database records.
