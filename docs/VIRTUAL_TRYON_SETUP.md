# STYLE CULTURE — AI Virtual Try-On Setup & Architecture Guide

This document describes the AI Virtual Try-On feature integrated into STYLE CULTURE's AI Style page, including provider evaluation, configuration, privacy policy, and deployment steps.

---

## 1. Why a Dedicated Virtual Try-On Provider Was Selected

STYLE CULTURE's existing Gemini integration uses **`gemini-3.5-flash-lite`** via the official `google-genai` SDK. That model excels at **text and multimodal understanding** (generating structured JSON styling recommendations and budget-matched outfits), **not** faithful garment-transfer image synthesis.

| Provider / Model | True Garment Try-On? | Resolution & Fidelity | Est. Cost / Image | Integration Simplicity |
| --- | --- | --- | --- | --- |
| **Gemini `gemini-3.5-flash-lite` (existing)** | No (text/JSON only) | N/A | Text tokens | Already used for AI Outfit Stylist |
| **FASHN Virtual Try-On v1.6 via fal.ai** *(Recommended)* | **Yes** (purpose-built fashion VTON) | **864×1296**; preserves face, hair, skin, pose & background | **~$0.075 / image** (~13 tries / $1) | Single REST call + `FAL_KEY` |
| **FASHN Direct REST API** *(Supported alt)* | **Yes** | 864×1296; same model family | Direct FASHN credit pricing | Async `/v1/run` + `/v1/status/{id}` + `FASHN_API_KEY` |
| **Google Vertex AI `virtual-try-on-001`** | Yes | Good, GCP IAM/project setup required | ~$0.04–$0.11 / image | Higher setup complexity; future adapter |

Both **`fal_fashn`** and **`fashn_direct`** are implemented behind the replaceable `VirtualTryOnProvider` abstract base class in `backend/app/services/tryon_providers.py`. Swapping in Vertex AI, Replicate IDM-VTON, or another model later only requires adding one adapter class.

---

## 2. Required Backend Environment Variables

Keep all credentials **strictly in backend env vars** (never `VITE_`-prefixed, never committed to Git):

```env
# Recommended provider selection ('auto' | 'fal_fashn' | 'fashn_direct')
TRYON_PROVIDER=auto

# Option A — Recommended: fal.ai hosting FASHN Virtual Try-On v1.6
FAL_KEY=your_fal_api_key_here
FAL_TRYON_MODEL=fal-ai/fashn/tryon/v1.6

# Option B — Alternative: FASHN Direct API
FASHN_API_KEY=

# Quality, limits, and retention
TRYON_MODE=balanced              # performance | balanced | quality
TRYON_TIMEOUT_SECONDS=90         # 15–180
TRYON_MAX_IMAGE_BYTES=5242880    # 5 MB
TRYON_MIN_DIMENSION_PX=256       # minimum width & height
TRYON_RETENTION_HOURS=24         # private temp file TTL (auto-cleaned)
```

### Getting a `FAL_KEY`
1. Create an account at [fal.ai](https://fal.ai/).
2. Generate an API key in **Dashboard → Keys**.
3. Add `FAL_KEY` as a **Secret** in Vercel Production environment variables (and optionally in local `backend/.env`).
4. Redeploy Vercel Production. `GET /api/tryon/config` will immediately report `configured: true`.

---

## 3. Image Processing & API Workflow

1. **Product Selection:** Clicking **AI Try On** on an apparel product page navigates to AI Style with that product pre-selected (persisted across refresh via `sessionStorage`). Users can also search live PostgreSQL products inside the Studio picker modal.
2. **Upload & Validation (`POST /api/tryon/generate`):**
   - Requires verified Supabase Bearer JWT (`401` if unauthenticated).
   - Rate-limited (`8` requests / `5 min` per client IP; distributed via Upstash Redis if configured).
   - Requires explicit `consent_external_ai=true`.
   - Validates MIME type (`JPG`/`JPEG`/`PNG`/`WEBP`), size (`≤ 5 MB`), magic bytes, Pillow decoding integrity, and dimensions (`256px`–`6000px`).
   - Validates `product_id` strictly against active PostgreSQL rows (never trusts frontend-supplied image URLs, prices, or user IDs).
   - Rejects unsupported non-apparel categories (`watches`, `footwear`, `bags`, `jewellery`, `accessories`).
3. **External Generation:** Encodes the user's photo as a base64 data URI in memory, retrieves the verified HTTPS garment image safely (with SSRF protection), calls the active `VirtualTryOnProvider`, and downloads the generated output securely.
4. **Private Delivery & Response:** Returns the generated image as a secure data URL (serverless-safe across Vercel cold starts) and stores a private temporary copy (`<tempdir>/styleculture_tryon_private`) with `user_id` ownership metadata, served only via authenticated `GET /api/tryon/results/{job_id}` (`Cache-Control: private, no-store`).

---

## 4. Privacy, Consent & Retention Policy

- **No permanent storage of personal photos:** User photographs are validated in memory, transmitted to the configured AI provider solely to render the requested look, and immediately discarded.
- **No public URLs:** Neither uploaded photos nor generated results are written to any public folder or CDN bucket.
- **Explicit disclosure & consent:** Users must check the external AI processing consent checkbox before generation.
- **Auto-cleanup & user deletion:** Private temporary outputs expire automatically after `TRYON_RETENTION_HOURS` (default `24h`) via opportunistic cleanup and can be deleted immediately via `DELETE /api/tryon/results/{job_id}` or the **Delete Result** button.
- **No model training:** STYLE CULTURE never uses uploaded photographs for training. Review the chosen provider's DPA/retention terms (e.g., fal.ai / FASHN API privacy policies) before enabling live public traffic.
- **Database audit table (`virtual_tryon_jobs`):** Stores non-sensitive job metadata only (`job_id`, `user_id`, `product_id`, status, latency, error code) — never raw images.

---

## 5. API Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/tryon/config` | Public | Safe readiness booleans, supported formats, privacy notice |
| `POST` | `/api/tryon/generate` | Required | Generate virtual try-on image (`multipart/form-data`) |
| `GET` | `/api/tryon/history` | Required | Current user's recent try-on metadata (no photos) |
| `GET` | `/api/tryon/results/{job_id}` | Required (owner) | Stream private temporary result bytes |
| `DELETE` | `/api/tryon/results/{job_id}` | Required (owner) | Immediately delete private temporary result |

---

## 6. Local & Production Setup

1. Apply `backend/migrations/007_virtual_tryon_jobs.sql` to PostgreSQL (idempotent, additive).
2. Add `FAL_KEY` (or `FASHN_API_KEY`) to `backend/.env` locally and Vercel Production Secrets.
3. Run verification:
   - `python -m compileall -q backend/app`
   - Run Virtual Try-On backend tests + regression suites
   - `npm run lint && npm run build`
4. Keep `RAZORPAY_MODE=test` and existing Gemini AI Outfit Stylist variables unchanged.
