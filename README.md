<div align="center">

# STYLE CULTURE

**Style that fits you. And your budget.**

An AI-powered personalized fashion marketplace and styling platform combining a scalable PostgreSQL product catalog, deterministic budget outfit optimization, Google Gemini AI styling recommendations, and end-to-end e-commerce workflows.

[**Live Production App**](https://styleculture.vercel.app) · [**API Documentation (Local)**](http://127.0.0.1:8000/docs) · [**Report an Issue**](https://github.com/ayushbadola74/STYLE-CULTURE/issues)

![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?style=flat-square&logo=fastapi&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-2-D71F00?style=flat-square&logo=sqlalchemy&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-336791?style=flat-square&logo=postgresql&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-google--genai-4285F4?style=flat-square&logo=google&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)

</div>

---

## Table of Contents

- [About the Project](#about-the-project)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Project Folder Structure](#project-folder-structure)
- [Database Architecture](#database-architecture)
- [Installation and Local Setup](#installation-and-local-setup)
- [Environment Variables](#environment-variables)
- [Running the Project](#running-the-project)
- [API Documentation](#api-documentation)
- [AI Integration](#ai-integration)
- [Security](#security)
- [Testing and Code Quality](#testing-and-code-quality)
- [Deployment](#deployment)
- [Current Project Status and Limitations](#current-project-status-and-limitations)
- [Future Improvements](#future-improvements)
- [Author](#author)
- [License](#license)

---

## About the Project

**STYLE CULTURE** is a full-stack fashion-tech web application designed to help shoppers discover cohesive outfits tailored to their personal style, occasion, and budget without jumping across disconnected stores or guessing combinations.

### The Problem It Solves
- **Decision fatigue:** Browsing large clothing catalogs without guidance makes coordinating complete outfits slow and frustrating.
- **Budget mismatch:** Standard storefronts surface individual items rather than complete, budget-constrained outfit combinations.
- **Fragmented styling and shopping:** Generic AI chatbots suggest clothing concepts that do not map to real catalog inventory, prices, or checkout workflows.

### Target Audience
- Everyday and budget-conscious shoppers seeking complete outfits within a defined INR budget.
- Style-focused shoppers looking for occasion-specific recommendations (casual, dinner, office, formal, festive, etc.).
- Developers and administrators managing a multi-category fashion catalog with bulk CSV import, variants, collections, and order workflows.

### The AI-Powered Experience
STYLE CULTURE pairs a database-backed marketplace (React + FastAPI + PostgreSQL/Supabase) with **Google Gemini** (`google-genai` SDK) to generate structured outfit recommendations grounded strictly in active PostgreSQL products, plus a deterministic **Budget Outfit Builder** and an extensible **Virtual Try-On** studio architecture ready for an external image-to-image provider.

---

## Key Features

The table below distinguishes features that are **fully implemented and live** from features that are **implemented in code but require external credentials or setup** to execute live.

| Category | Feature | Status | Details |
| --- | --- | --- | --- |
| **Catalog & Storefront** | Dynamic product catalog | Implemented | Server-side pagination, category hierarchy, brands, and collections backed by PostgreSQL |
| **Discovery** | Search, filtering & sorting | Implemented | Search (`pg_trgm` trigram indexes), category, brand, collection, gender, occasion, size, color, price range, sale/stock filters, sorting, and facets |
| **Product Details** | Product modal & variants | Implemented | Multi-image gallery, size/color variants with SKU, price, discount, stock display, specifications, and related products |
| **Collections & Home** | Dynamic storefront sections | Implemented | Database-driven homepage sections and collection detail views (`GET /api/storefront`, `GET /api/collections/{slug}`) |
| **Budget Builder** | Deterministic outfit optimizer | Implemented | Builds balanced multi-category outfits from real PostgreSQL products within budget, with `variant_offset` pagination/regeneration |
| **Authentication** | Supabase Auth & profiles | Implemented | Signup, login, logout, session persistence, JWT verification (JWKS RS256/ES256 or legacy HS256), and user profile APIs |
| **Shopping Cart** | Persistent cart & guest merge | Implemented | Add, update quantity, remove, clear, stock validation, server-side subtotal/discount/shipping calculation, guest-to-DB cart merge |
| **Wishlist** | Wishlist & move-to-bag | Implemented | Save/remove products with optional variant metadata, duplicate prevention, and one-click move to cart |
| **Addresses** | Customer address book | Implemented | Multiple delivery addresses per user, default address switching, and Indian phone/PIN code validation |
| **Orders & Tracking** | Order management lifecycle | Implemented | Unique order numbers, immutable historical price/product/address snapshots, status history, cancellation with inventory restore, and return requests |
| **AI Stylist** | Gemini outfit curation | Implemented | Structured JSON recommendations via `google-genai` (`gemini-3.5-flash-lite` default), optional in-memory photo analysis, grounded in real DB products |
| **Payments** | Razorpay TEST mode integration | Requires Credentials | Order creation, HMAC-SHA256 verification, authoritative payment lookup, webhook idempotency & audit (`webhook_events`), safe fallback when unconfigured |
| **Notifications** | In-app + transactional SMTP email | Requires Credentials | DB-backed notifications always work; editorial HTML/text emails, retries, and `CRON_SECRET` retry endpoint require SMTP env vars |
| **Virtual Try-On** | Studio UI, API & provider layer | Setup Deferred | Full 5-step studio UI, "AI Try On" button on apparel pages, validation, consent, audit table, and replaceable provider layer; live generation requires an external provider (Hugging Face ZeroGPU setup is currently deferred) |
| **Admin Console** | Protected RBAC dashboard | Implemented | Manage products, images, categories, brands, collections, variants, inventory, homepage sections, bulk CSV imports, orders, notification retries, operational health, and try-on usage |
| **Rate Limiting** | Upstash Redis REST (optional) | In-Memory Default | Uses Upstash Redis when configured; falls back automatically to per-process in-memory sliding window |
| **UI / UX** | Responsive editorial design | Implemented | Ivory/stone/charcoal palette (`#F7F7F5`, `#EFEDE8`, `#181818`), Cormorant Garamond & Plus Jakarta Sans, desktop & mobile layouts |

---

## Technology Stack

### Frontend
- **React 19** (`^19.2.8`) & **React DOM** (`^19.2.8`)
- **Vite** (`^5.4.21`) with `@vitejs/plugin-react` (`^4.7.0`)
- **Tailwind CSS** (`^3.4.19`), **PostCSS** (`^8.5.29`), **Autoprefixer** (`^10.6.1`)
- **Supabase JS Client** (`@supabase/supabase-js` pinned at `2.109.0` for Node.js 20 compatibility)
- **Lucide React** (`^1.53.0`) for iconography
- **Canvas Confetti** (`^1.9.4`) for celebration feedback on AI styling results
- **Oxlint** (`1.16.0`) for linting

### Backend
- **Python 3.10+** (verified on Python 3.13 locally)
- **FastAPI** (`>=0.100.0`) & **Uvicorn** (`>=0.22.0`)
- **SQLAlchemy 2** (`>=2.0.0`) with **psycopg** (`psycopg[binary]>=3.1.0`)
- **Pydantic v2** (`>=2.0.0`)
- **PyJWT** (`PyJWT[crypto]>=2.8.0`) for JWKS / HS256 JWT verification
- **Google GenAI SDK** (`google-genai>=1.0.0`)
- **HTTPX** (`>=0.27.0`) & **Requests** (`>=2.31.0`)
- **python-dotenv** (`>=1.0.0`) & **python-multipart** (`>=0.0.6`)

### Database & External Services
- **PostgreSQL** hosted on **Supabase** (with `pg_trgm` trigram search indexes)
- **Supabase Authentication** (RS256/ES256 JWKS or HS256)
- **Google Gemini API** (AI Outfit Stylist text/multimodal understanding)
- **Razorpay** (TEST mode payment architecture; credentials required to activate)
- **SMTP Email** (optional transactional email delivery; credentials required to activate)
- **Upstash Redis REST** (optional distributed rate limiting across serverless instances)
- **External Virtual Try-On Provider** (replaceable adapter interface; currently unconfigured / deferred)

### Deployment
- **Vercel** multi-service deployment configured in [`vercel.json`](vercel.json) (`frontend` Vite SPA + `backend` FastAPI `app.main:app`)

---

## System Architecture

```mermaid
flowchart LR
    User["User Browser (Desktop / Mobile)"]
    FE["Frontend (React 19 + Vite on Vercel)"]
    API["Backend API (FastAPI app.main:app on Vercel)"]
    DB[("Supabase PostgreSQL (22 tables)")]
    SupaAuth["Supabase Auth (JWKS / JWT)"]
    Gemini["Google Gemini API (google-genai)"]
    RP["Razorpay API (Optional / TEST Mode)"]
    SMTP["SMTP Server (Optional)"]
    Redis["Upstash Redis REST (Optional)"]
    VTO["Virtual Try-On Provider (Deferred / Unconfigured)"]

    User -->|"HTTPS"| FE
    FE -->|"Sign Up / Sign In / Session"| SupaAuth
    FE -->|"/api/* (REST + Bearer JWT)"| API
    API -->|"Verify JWT (RS256/ES256/HS256)"| SupaAuth
    API -->|"SQLAlchemy 2 + psycopg"| DB
    API -->|"AI Styling Recommendations"| Gemini
    API -.->|"Orders / Verify / Webhooks"| RP
    API -.->|"HTML + Text Transactional Email"| SMTP
    API -.->|"Distributed Rate Limiting"| Redis
    API -.->|"External Image-to-Image Try-On"| VTO
```

### Request-Response Flow
1. **Frontend Routing:** In production, Vercel rewrites `/api(/.*)?` to the FastAPI backend service and all other routes `/(.*)` to the Vite React SPA. Locally, Vite proxies `/api` requests to `http://127.0.0.1:8000` (configured in [`vite.config.js`](vite.config.js)).
2. **Authentication:** Users sign in directly via the official `@supabase/supabase-js` client. Authenticated API requests include `Authorization: Bearer <access_token>`.
3. **Authorization & Validation:** FastAPI validates every token against Supabase JWKS (or HS256 secret), resolves the PostgreSQL `User` record, enforces ownership checks on customer resources (`cart`, `wishlist`, `addresses`, `orders`, `notifications`, `tryon`), and enforces server-side `role == 'admin'` on all `/api/admin/*` endpoints.
4. **Data & External Calls:** Prices, discounts, shipping fees, and inventory deductions are computed and locked server-side inside PostgreSQL transactions. External integrations (Gemini, Razorpay, SMTP, Redis, Try-On) are isolated inside `backend/app/services/` and fail honestly with explicit HTTP errors when unconfigured.

---

## Project Folder Structure

Verified against the repository layout (excluding `node_modules/`, `dist/`, `.venv/`, `.git/`, and `__pycache__/`):

```text
.
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI entrypoint (app.main:app), CORS, routers
│   │   ├── ai/                          # Legacy Gemini helper retained for compatibility
│   │   ├── core/
│   │   │   ├── auth.py                  # Supabase JWT verification & RBAC dependencies
│   │   │   ├── config.py                # Environment-based Pydantic settings
│   │   │   └── rate_limit.py            # Upstash Redis REST / in-memory rate limiter
│   │   ├── database/                    # Legacy seed data module
│   │   ├── db/
│   │   │   ├── base.py                  # SQLAlchemy declarative Base
│   │   │   └── session.py               # Pooled PostgreSQL engine & session dependency
│   │   ├── models/
│   │   │   ├── catalog.py               # Category, Product, ProductImage, Inventory
│   │   │   ├── commerce.py              # Cart, CartItem, WishlistItem, Address, Payment,
│   │   │   │                            # OrderStatusHistory, Notification, WebhookEvent
│   │   │   ├── marketplace.py           # Brand, Collection, CollectionProduct,
│   │   │   │                            # ProductVariant, HomepageSection
│   │   │   ├── order.py                 # DeliveryHub, Order, OrderItem
│   │   │   ├── tryon.py                 # VirtualTryOnJob (audit metadata only)
│   │   │   └── user.py                  # User profile & role
│   │   ├── routes/
│   │   │   ├── admin.py                 # Admin product/category/image CRUD
│   │   │   ├── admin_marketplace.py     # Admin brands, collections, variants, inventory,
│   │   │   │                            # homepage sections & CSV bulk import
│   │   │   ├── admin_orders.py          # Admin order management, retries & ops health
│   │   │   ├── auth.py                  # GET /api/auth/me
│   │   │   ├── budget.py                # POST /api/budget/build
│   │   │   ├── catalog.py               # Public categories & products endpoints
│   │   │   ├── commerce.py              # Cart, wishlist, addresses, checkout, Razorpay,
│   │   │   │                            # orders, notifications & cron retry endpoint
│   │   │   ├── health.py                # API, database & readiness health endpoints
│   │   │   ├── marketplace.py           # Brands, collections, facets, storefront
│   │   │   ├── style.py                 # POST /api/style/recommend (Gemini)
│   │   │   ├── tryon.py                 # Virtual Try-On & admin usage endpoints
│   │   │   └── users.py                 # GET/PUT /api/users/me
│   │   ├── schemas/                     # Pydantic v2 request/response schemas
│   │   ├── services/
│   │   │   ├── budget_builder.py        # Multi-variant DB-backed outfit builder
│   │   │   ├── budget_optimizer.py      # Deterministic outfit selection algorithm
│   │   │   ├── csv_import.py            # Bulk CSV validation & safe product importer
│   │   │   ├── email_templates.py       # Responsive HTML + plain-text email templates
│   │   │   ├── gemini_stylist.py        # Google GenAI SDK integration & image validation
│   │   │   ├── notifications.py         # Deduped DB notifications + SMTP retry logic
│   │   │   ├── order_service.py         # Cart totals, snapshots, inventory lock/restore
│   │   │   ├── razorpay_service.py      # Razorpay REST + HMAC-SHA256 verification
│   │   │   ├── tryon_providers.py       # Replaceable VirtualTryOnProvider adapters
│   │   │   ├── tryon_storage.py         # Image checks, SSRF guard & private TTL storage
│   │   │   └── user_service.py          # User provisioning & profile update logic
│   │   └── utils/                       # Legacy budget optimizer utility
│   ├── migrations/
│   │   ├── 001_phase2_user_profile_auth.sql
│   │   ├── 002_phase6_user_admin_role.sql
│   │   ├── 003_phase7_scalable_marketplace.sql
│   │   ├── 004_variant_inventory_and_search_indexes.sql
│   │   ├── 005_phase8_ecommerce_experience.sql
│   │   ├── 006_phase9_payments_notifications_hardening.sql
│   │   ├── 007_virtual_tryon_jobs.sql
│   │   └── README.md
│   ├── scripts/
│   │   ├── promote_admin.py             # CLI utility to promote an existing user to admin
│   │   ├── reconcile_orders_inventory.py# Read-only order/payment/inventory audit script
│   │   ├── seed_demo_catalog.py         # Idempotent initial demo catalog seeder
│   │   └── seed_large_catalog.py        # Idempotent expanded demo catalog seeder
│   └── requirements.txt
├── docs/
│   ├── EMAIL_AND_RAZORPAY_SETUP.md      # SMTP, Razorpay TEST mode, Redis & Cron guide
│   ├── HUGGINGFACE_ZEROGPU_SETUP.md     # Deferred ZeroGPU deployment guide
│   └── VIRTUAL_TRYON_SETUP.md           # Virtual Try-On architecture & provider guide
├── public/                              # Static icons, favicon, redirect rules
├── src/
│   ├── api/products.js                  # Legacy product helper module
│   ├── assets/                          # Static image/SVG assets
│   ├── components/
│   │   ├── admin/                       # Brands, BulkImport, Collections, Homepage,
│   │   │                                # Orders, Variants management tabs
│   │   ├── dashboard/                   # Addresses, Notifications, Orders tabs
│   │   ├── AuthModal.jsx                # Login & signup modal
│   │   ├── BudgetOptimizer.jsx          # Budget optimization UI widget
│   │   ├── CartDrawer.jsx               # Slide-over shopping bag drawer
│   │   ├── FAQSection.jsx, Footer.jsx, FullscreenMenu.jsx, Navbar.jsx
│   │   ├── ProductCard.jsx, ProductCardSkeleton.jsx
│   │   ├── StartupInfographic.jsx, TeamSection.jsx, Toast.jsx
│   │   └── VirtualTryOnStudio.jsx       # 5-step Virtual Try-On studio UI
│   ├── context/
│   │   ├── AuthContext.jsx              # Supabase session & DB profile context
│   │   └── CartContext.jsx              # Guest/authenticated cart state & sync
│   ├── data/productsData.js             # Legacy static data file (not used by live catalog)
│   ├── lib/supabase.js                  # Supabase JS client initialization
│   ├── pages/
│   │   ├── AboutUs.jsx
│   │   ├── AdminDashboard.jsx
│   │   ├── AIStylist.jsx                # Virtual Try-On + Gemini AI Outfit Stylist
│   │   ├── BudgetCollection.jsx
│   │   ├── Checkout.jsx
│   │   ├── Dashboard.jsx
│   │   ├── ExploreStyles.jsx
│   │   ├── Home.jsx
│   │   └── ProductCatalog.jsx
│   ├── services/
│   │   ├── adminApi.js                  # Admin catalog/category/image API wrappers
│   │   ├── adminMarketplaceApi.js       # Admin marketplace & CSV import wrappers
│   │   ├── adminOrdersApi.js            # Admin orders API wrappers
│   │   ├── api.js                       # Public catalog, storefront, Gemini, budget & try-on
│   │   ├── apiClient.js                 # Shared fetch wrapper (timeout, errors, Bearer auth)
│   │   ├── commerceApi.js               # Cart, wishlist, addresses, checkout, orders, payments
│   │   └── userApi.js                   # Authenticated user profile wrappers
│   ├── App.jsx                          # App shell, navigation & Product Detail modal
│   ├── index.css                        # Tailwind CSS v3 directives & theme styles
│   └── main.jsx                         # React entrypoint
├── .env.example                         # Safe environment variable template
├── .oxlintrc.json                       # Oxlint configuration
├── index.html                           # Fonts (Cormorant Garamond, Plus Jakarta Sans)
├── netlify.toml                         # Legacy/alternate static hosting config
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── vercel.json                          # Active Vercel multi-service deployment config
└── vite.config.js                       # Vite dev server & /api proxy config
```

---

## Database Architecture

STYLE CULTURE uses **PostgreSQL** (hosted on Supabase) managed through **SQLAlchemy 2** (`22` ORM tables total). Schema evolution is handled by clean, idempotent, transactional SQL migrations under [`backend/migrations/`](backend/migrations/).

### Table Groups

| Domain | Tables | Responsibility |
| --- | --- | --- |
| **Users & Auth** | `users` | Links `supabase_user_id` to profile fields (name, email, phone, gender, date of birth, height, body shape, skin tone, size, preferred style/colors/budget/occasions) and server-enforced `role` (`'user'` / `'admin'`). |
| **Catalog & Marketplace** | `categories`, `brands`, `collections`, `collection_products`, `products`, `product_images`, `product_variants`, `homepage_sections` | Hierarchical categories, brand entities, dynamic collections (many-to-many with products), base product metadata, multi-image galleries, size/color SKU variants, demo flag (`is_demo`), and admin-controlled homepage sections. |
| **Fulfillment & Inventory** | `delivery_hubs`, `inventory` | Delivery hubs and hub-level stock linked to products and optionally `product_variants` (`inventory.variant_id` FK). |
| **Cart, Wishlist & Addresses** | `carts`, `cart_items`, `wishlist_items`, `addresses` | Persistent authenticated carts and wishlists (with optional variant mapping) and validated customer delivery addresses with default selection. |
| **Orders & Payments** | `orders`, `order_items`, `order_status_history`, `payments`, `webhook_events` | Immutable order snapshots (name, SKU, brand, image, unit price, address), Razorpay order/payment IDs, idempotency keys, inventory deduction/restoration flags, full status audit trail, and webhook event deduplication/audit. |
| **Notifications** | `notifications` | In-app notifications plus email delivery status (`sent`, `pending_email_config`, `pending_retry`, `failed`, `in_app_only`), `dedupe_key`, retry count, failure classification (`temporary`/`permanent`), and sanitized error notes. |
| **AI Virtual Try-On** | `virtual_tryon_jobs` | Audit metadata only (user, product snapshot, garment category, provider, model, status, consent boolean, latency, expiry). Raw user photographs are never stored in the database. |

### SQL Migrations

| File | Description |
| --- | --- |
| `001_phase2_user_profile_auth.sql` | Adds `supabase_user_id`, `phone`, `date_of_birth`, `preferred_colors`, and `preferred_occasions` to `users` plus unique index. |
| `002_phase6_user_admin_role.sql` | Adds `role` (`'user'` / `'admin'`) check constraint and index to `users`. |
| `003_phase7_scalable_marketplace.sql` | Creates `brands`, `collections`, `collection_products`, `product_variants`, and `homepage_sections`; adds marketplace columns and indexes on `products`. |
| `004_variant_inventory_and_search_indexes.sql` | Adds nullable `inventory.variant_id` FK + index; enables `pg_trgm` in `extensions` and adds GIN trigram indexes for `lower(name)`, `lower(brand)`, and `lower(sku)`. |
| `005_phase8_ecommerce_experience.sql` | Creates `carts`, `cart_items`, `wishlist_items`, `addresses`, `payments`, `order_status_history`, and `notifications`; extends `orders` and `order_items`. |
| `006_phase9_payments_notifications_hardening.sql` | Adds `dedupe_key`, `retry_count`, `max_retries`, `failure_type`, `last_error`, `last_attempt_at`, and `sent_at` to `notifications`; creates `webhook_events`. |
| `007_virtual_tryon_jobs.sql` | Creates `virtual_tryon_jobs` metadata audit table. |

---

## Installation and Local Setup

### Prerequisites
- **Git**
- **Node.js** `20.x` (project pins `@supabase/supabase-js@2.109.0` and `oxlint@1.16.0` for Node 20 compatibility) and **npm**
- **Python** `3.10+` (with `pip` and `venv`)
- A **PostgreSQL** database (local PostgreSQL or a **Supabase** project) for full catalog, auth, and e-commerce features

### 1. Clone the Repository

```bash
git clone https://github.com/ayushbadola74/styleculture.git
cd styleculture
```

*(Note: The `origin` remote currently configured in this workspace is `https://github.com/ayushbadola74/STYLE-CULTURE.git`.)*

### 2. Frontend Setup

From the project root:

```bash
npm install
```

### 3. Backend Setup

Create and activate a Python virtual environment, then install dependencies from `backend/requirements.txt`:

**Windows PowerShell:**
```powershell
python -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
```

**macOS / Linux:**
```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
```

### 4. Environment Configuration

Copy `.env.example` to `.env` (never commit `.env` to Git):

**Windows PowerShell:**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

Update `.env` with your PostgreSQL, Supabase, and Gemini credentials. Optional integrations (Razorpay, SMTP, Upstash Redis, Virtual Try-On) can remain blank while developing.

### 5. Database Migrations (PostgreSQL)

Run migrations in numeric order against your PostgreSQL database:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/001_phase2_user_profile_auth.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/002_phase6_user_admin_role.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/003_phase7_scalable_marketplace.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/004_variant_inventory_and_search_indexes.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/005_phase8_ecommerce_experience.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/006_phase9_payments_notifications_hardening.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/007_virtual_tryon_jobs.sql
```

On a brand-new empty database, create base SQLAlchemy tables first (`Base.metadata.create_all`), then run any subsequent migrations. See [`backend/migrations/README.md`](backend/migrations/README.md) for details.

To promote an existing registered user to `admin` (after they sign up and hit `/api/users/me` once):

```bash
cd backend
python scripts/promote_admin.py
```

---

## Environment Variables

All documented variables come directly from [`.env.example`](.env.example) and [`backend/app/core/config.py`](backend/app/core/config.py).

> **Security Warning:** Variables prefixed with `VITE_` are bundled into public client-side JavaScript by Vite. **Never** put database URLs, Supabase `service_role` keys, `GEMINI_API_KEY`, `RAZORPAY_KEY_SECRET`, `SMTP_PASSWORD`, `HF_TOKEN`, or any other secret in a `VITE_*` variable.

### Frontend Variables (Public Only)

| Variable | Required | Description / Source |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Optional | Backend base URL (e.g., `http://127.0.0.1:8000`). Leave blank to use relative `/api` (Vite proxy in dev, Vercel rewrite in prod). |
| `VITE_SUPABASE_URL` | Yes (for Auth) | Project URL from Supabase Dashboard → Project Settings → API. |
| `VITE_SUPABASE_ANON_KEY` | Yes (for Auth) | Public `anon` key from Supabase Dashboard → Project Settings → API. |

### Backend Core, Database & Auth

| Variable | Default | Description / Source |
| --- | --- | --- |
| `APP_NAME` | `STYLE CULTURE API` | Display name in OpenAPI and health checks. |
| `APP_VERSION` | `1.0.0` | API version string. |
| `ENVIRONMENT` | `development` | Runtime environment label. |
| `DEBUG` | `false` | Enable debug mode flag. |
| `CORS_ORIGINS` | `http://localhost:5173,...` | Comma-separated allowed origins. |
| `CORS_ALLOW_CREDENTIALS` | `true` | Disabled automatically if wildcard `*` origin is set. |
| `DATABASE_URL` | — | PostgreSQL connection string (`postgresql+psycopg://...`). From local Postgres or Supabase Connect settings. |
| `DB_POOL_SIZE` | `5` | SQLAlchemy connection pool size. |
| `DB_MAX_OVERFLOW` | `10` | Max overflow connections beyond pool size. |
| `DB_POOL_TIMEOUT` | `30` | Pool checkout timeout in seconds. |
| `DB_POOL_RECYCLE` | `1800` | Recycle connections after N seconds. |
| `DB_ECHO` | `false` | Log SQL statements when `true`. |
| `SUPABASE_URL` | — | Used to build JWKS URL (`{url}/auth/v1/.well-known/jwks.json`) and verify RS256/ES256 tokens. |
| `SUPABASE_ANON_KEY` | — | Optional backend reference to Supabase anon key. |
| `SUPABASE_JWT_SECRET` | — | Only needed for legacy HS256-signed Supabase tokens. |

### Backend AI, Payments, Email & Optional Services

| Variable | Default | Description / Source |
| --- | --- | --- |
| `GEMINI_API_KEY` | — | Required for AI Outfit Stylist. Obtained from Google AI Studio. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Configurable Gemini model ID. |
| `GEMINI_TIMEOUT_SECONDS` | `30` | Gemini request timeout (5–120 s). |
| `GEMINI_MAX_IMAGE_BYTES` | `5242880` | Max upload size for optional styling photo (5 MB). |
| `TRYON_PROVIDER` | `auto` | Provider selector: `auto`, `huggingface`, `fal_fashn`, or `fashn_direct`. |
| `HF_SPACE_ID` / `HF_SPACE_URL` | — | Deferred: Hugging Face Space ID (`owner/space`) or explicit URL. |
| `HF_TOKEN` | — | Deferred: Hugging Face read token (`hf_...`). |
| `HF_TRYON_API_NAME` | `tryon` | Gradio endpoint name. |
| `HF_TRYON_TIMEOUT_SECONDS` | `120` | Space HTTP/SSE timeout (20–240 s). |
| `TRYON_DAILY_MAX_GENERATIONS` | `0` | Optional 24h soft cap (`0` = disabled). |
| `TRYON_DAILY_GPU_SECONDS_BUDGET` | `0` | Optional 24h GPU-second budget (`0` = disabled). |
| `TRYON_DUPLICATE_COOLDOWN_SECONDS` | `20` | Per-user/product repeat cooldown. |
| `FAL_KEY` / `FAL_TRYON_MODEL` | `fal-ai/fashn/tryon/v1.6` | Optional paid fal.ai try-on adapter (inactive unless set). |
| `FASHN_API_KEY` | — | Optional paid FASHN direct adapter (inactive unless set). |
| `TRYON_MODE` | `balanced` | `performance`, `balanced`, or `quality`. |
| `TRYON_TIMEOUT_SECONDS` | `90` | External try-on request timeout. |
| `TRYON_MAX_IMAGE_BYTES` | `5242880` | Max uploaded person photo size (5 MB). |
| `TRYON_MIN_DIMENSION_PX` | `256` | Minimum width and height in pixels. |
| `TRYON_RETENTION_HOURS` | `24` | Auto-cleanup TTL for private temporary results. |
| `RAZORPAY_MODE` | `test` | Payment mode (`test` mode recommended until approved for live). |
| `RAZORPAY_KEY_ID` | — | Razorpay public key ID (`rzp_test_...`). |
| `RAZORPAY_KEY_SECRET` | — | Razorpay secret key (backend only). |
| `RAZORPAY_WEBHOOK_SECRET` | — | Webhook HMAC signing secret from Razorpay Dashboard. |
| `SMTP_HOST`, `SMTP_PORT` | `—`, `587` | SMTP server host and STARTTLS port. |
| `SMTP_USER`, `SMTP_PASSWORD` | — | SMTP credentials / API key. |
| `EMAIL_FROM` | — | Sender address for transactional emails. |
| `UPSTASH_REDIS_REST_URL` | — | Optional Upstash Redis REST endpoint for distributed rate limiting. |
| `UPSTASH_REDIS_REST_TOKEN` | — | Optional Upstash Redis bearer token. |
| `CRON_SECRET` | — | Optional secret protecting `POST /api/internal/notifications/retry`. |
| `CLOUDINARY_CLOUD_NAME` / `API_KEY` / `API_SECRET` | — | Planned media storage placeholders (not yet wired). |

---

## Running the Project

Run backend and frontend in two separate terminals:

### 1. Start the Backend (FastAPI)

Must be run from the `backend/` directory so `app.main:app` resolves properly:

```bash
cd backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Start the Frontend (Vite)

From the repository root:

```bash
npm run dev
```

### Local URLs

| Service | URL |
| --- | --- |
| **Frontend Web App** | http://localhost:5173 |
| **Backend API Base** | http://127.0.0.1:8000 |
| **Interactive Swagger Docs** | http://127.0.0.1:8000/docs |
| **ReDoc API Docs** | http://127.0.0.1:8000/redoc |
| **API Health Check** | http://127.0.0.1:8000/api/health |
| **Database Health Check** | http://127.0.0.1:8000/api/health/database |
| **Service Readiness** | http://127.0.0.1:8000/api/health/readiness |

---

## API Documentation

All **96** OpenAPI operations below were extracted directly from `app.main:app`. Full request/response schemas are viewable at `/docs`.

### Root & Health

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/` | API online metadata and brand tagline |
| `GET` | `/api/health` | Service liveness check |
| `GET` | `/api/health/database` | Live PostgreSQL connectivity check (`503` when unavailable) |
| `GET` | `/api/health/readiness` | Safe non-secret booleans for DB, Gemini, Razorpay, SMTP, Redis, Try-On |

### Authentication & Users

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/auth/me` | Verify Supabase token and return/sync current user profile |
| `GET` | `/api/users/me` | Get authenticated user's profile |
| `PUT` | `/api/users/me` | Update authenticated user's profile fields |

### Catalog & Marketplace (Public)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/categories` | List active product categories |
| `GET` | `/api/products` | Paginated, filtered, searched, and sorted products |
| `GET` | `/api/products/{product_identifier}` | Fetch product detail by ID or SKU |
| `GET` | `/api/products/{product_identifier}/related` | Fetch related products |
| `GET` | `/api/brands` | List active brands |
| `GET` | `/api/collections` | List active collections (supports `featured` filter) |
| `GET` | `/api/collections/{slug}` | Collection detail and paginated products |
| `GET` | `/api/catalog/facets` | Available filter facets (brands, sizes, colors, occasions, price range) |
| `GET` | `/api/storefront` | Dynamic homepage sections and totals |

### AI Stylist, Budget Builder & Virtual Try-On

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/style/recommend` | Gemini AI outfit recommendation (JSON or multipart with optional photo) |
| `POST` | `/api/budget/build` | Deterministic DB-backed budget outfit builder with `variant_offset` |
| `GET` | `/api/tryon/config` | Public try-on readiness, limits, privacy notice & rolling 24h usage |
| `POST` | `/api/tryon/generate` | Authenticated, consented try-on generation (requires configured provider) |
| `GET` | `/api/tryon/history` | Authenticated user's try-on job metadata (no raw photos) |
| `GET` | `/api/tryon/results/{job_id}` | Stream private temporary generated image (owner only) |
| `DELETE` | `/api/tryon/results/{job_id}` | Delete private temporary generated image (owner only) |

### E-Commerce (Cart, Wishlist, Addresses, Checkout, Payments, Orders, Notifications)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` / `DELETE` | `/api/cart` | Retrieve or clear authenticated user's cart |
| `POST` | `/api/cart/items` | Add item/variant to cart with stock check |
| `PUT` / `DELETE` | `/api/cart/items/{item_id}` | Update quantity or remove cart item |
| `POST` | `/api/cart/merge` | Merge guest cart items into authenticated DB cart |
| `GET` / `POST` | `/api/wishlist` | List or add wishlist items |
| `DELETE` | `/api/wishlist/{item_id}` | Remove wishlist item |
| `POST` | `/api/wishlist/{item_id}/move-to-cart` | Move wishlist item into cart |
| `GET` / `POST` | `/api/addresses` | List or create delivery addresses |
| `PUT` / `DELETE` | `/api/addresses/{address_id}` | Update or delete an address |
| `PATCH` | `/api/addresses/{address_id}/default` | Set default delivery address |
| `GET` | `/api/payments/config` | Non-secret Razorpay readiness and mode |
| `POST` | `/api/checkout/orders` | Create order from DB cart with atomic inventory deduction |
| `POST` | `/api/payments/verify` | Verify Razorpay HMAC signature and payment amount server-side |
| `POST` | `/api/payments/failure` | Record failed payment and restore eligible inventory |
| `POST` | `/api/payments/webhook` | Raw-body HMAC-verified Razorpay webhook with idempotency |
| `GET` | `/api/orders` | List authenticated user's orders |
| `GET` | `/api/orders/{order_id}` | Get order detail (owner only) |
| `POST` | `/api/orders/{order_id}/cancel` | Cancel eligible order and restore inventory once |
| `POST` | `/api/orders/{order_id}/return` | Submit return request for delivered order |
| `GET` | `/api/notifications` | List authenticated user's notifications |
| `PATCH` | `/api/notifications/{notification_id}/read` | Mark notification as read |
| `POST` | `/api/internal/notifications/retry` | Cron-safe notification retry (`Authorization: Bearer <CRON_SECRET>`) |

### Admin Management (Requires `role == 'admin'`)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` / `POST` | `/api/admin/products` | List or create products |
| `GET` / `PUT` / `DELETE` | `/api/admin/products/{product_id}` | Retrieve, update, or safely delete product |
| `PATCH` | `/api/admin/products/{product_id}/status` | Activate/deactivate product |
| `POST` | `/api/admin/products/{product_id}/images` | Add product image metadata |
| `PUT` / `DELETE` | `/api/admin/products/{product_id}/images/{image_id}` | Update or delete product image metadata |
| `GET` / `POST` | `/api/admin/products/{product_id}/variants` | List or create product variants |
| `PUT` / `DELETE` | `/api/admin/variants/{variant_id}` | Update or delete variant |
| `GET` / `PUT` | `/api/admin/inventory/{product_id}` | Read or update hub/variant inventory |
| `GET` / `POST` | `/api/admin/categories` | List or create categories |
| `PUT` / `DELETE` | `/api/admin/categories/{category_id}` | Update or safely delete category |
| `PATCH` | `/api/admin/categories/{category_id}/status` | Activate/deactivate category |
| `GET` / `POST` | `/api/admin/brands` | List or create brands |
| `PUT` / `DELETE` | `/api/admin/brands/{brand_id}` | Update or delete brand |
| `PATCH` | `/api/admin/brands/{brand_id}/status` | Activate/deactivate brand |
| `GET` / `POST` | `/api/admin/collections` | List or create collections |
| `PUT` / `DELETE` | `/api/admin/collections/{collection_id}` | Update or delete collection |
| `PATCH` | `/api/admin/collections/{collection_id}/status` | Activate/deactivate collection |
| `POST` | `/api/admin/collections/{collection_id}/products` | Assign product to collection |
| `DELETE` | `/api/admin/collections/{collection_id}/products/{product_id}` | Remove product from collection |
| `GET` / `POST` | `/api/admin/homepage-sections` | List or create homepage sections |
| `PUT` / `DELETE` | `/api/admin/homepage-sections/{section_id}` | Update or delete homepage section |
| `PATCH` | `/api/admin/homepage-sections/{section_id}/status` | Activate/deactivate homepage section |
| `GET` | `/api/admin/import/template` | Download bulk product CSV template |
| `POST` | `/api/admin/import/products` | Validate, dry-run, or import products via CSV |
| `GET` | `/api/admin/orders` | List/search/filter all customer orders |
| `GET` | `/api/admin/orders/{order_id}` | View full order detail |
| `PATCH` | `/api/admin/orders/{order_id}/status` | Update order status (with inventory restore & email) |
| `POST` | `/api/admin/orders/{order_id}/cancel` | Cancel eligible order |
| `POST` | `/api/admin/notifications/retry` | Manually retry temporary email delivery failures |
| `GET` | `/api/admin/health/operations` | Payment, notification, webhook & rate limiter metrics |
| `GET` | `/api/admin/tryon/usage` | Shared 24h/7d try-on usage, latency & error breakdown |

---

## AI Integration

### 1. Google Gemini AI Outfit Stylist (Live)
- Implemented in [`backend/app/services/gemini_stylist.py`](backend/app/services/gemini_stylist.py) and [`backend/app/routes/style.py`](backend/app/routes/style.py) using the official **`google-genai`** Python SDK.
- Default model: `gemini-3.5-flash-lite` (configurable via `GEMINI_MODEL`).
- Accepts user preferences (budget, style, occasion, gender, height, body shape, skin tone, size, preferred colors, notes) and an optional reference photograph validated in memory.
- Enforces strict Pydantic JSON output validation and matches recommended product IDs against active, in-stock PostgreSQL records so hallucinated IDs are dropped.
- Returns explicit HTTP errors (`503` unconfigured, `429` rate limit, `502` auth/bad response, `504` timeout) without fabricating recommendations.

### 2. AI Virtual Try-On Architecture (Provider Setup Deferred)
- Implemented across [`backend/app/services/tryon_providers.py`](backend/app/services/tryon_providers.py), [`backend/app/services/tryon_storage.py`](backend/app/services/tryon_storage.py), [`backend/app/routes/tryon.py`](backend/app/routes/tryon.py), and [`src/components/VirtualTryOnStudio.jsx`](src/components/VirtualTryOnStudio.jsx).
- Because `gemini-3.5-flash-lite` is a text/multimodal-understanding model and cannot perform faithful garment-transfer image synthesis, try-on uses a replaceable `VirtualTryOnProvider` abstraction.
- **Current status:** No live try-on provider is currently configured on the production deployment (`GET /api/tryon/config` returns `configured: false`). **Hugging Face ZeroGPU setup is currently deferred** — the `hf_space_tryon/` Space is not created or deployed in this repository. Optional paid adapters (`fal_fashn`, `fashn_direct`) are also unconfigured. The interface honestly displays a configuration notice rather than returning fake outputs.
- See [`docs/VIRTUAL_TRYON_SETUP.md`](docs/VIRTUAL_TRYON_SETUP.md) and [`docs/HUGGINGFACE_ZEROGPU_SETUP.md`](docs/HUGGINGFACE_ZEROGPU_SETUP.md) for architecture notes and deferred setup steps.

---

## Security

Only protections verified in the codebase are listed below:

- **JWT Authentication:** Strict algorithm allowlist (`RS256`, `ES256` via Supabase JWKS with cached keys; optional `HS256` legacy secret). Rejects missing, malformed, expired, or unsupported-algorithm tokens with `401`. Never accepts `"none"` or client-supplied user IDs.
- **Role-Based Authorization & Ownership:** All `/api/admin/*` routes verify PostgreSQL `User.role == 'admin'` and `is_active` server-side (`403` for non-admin users). Customer routes (`cart`, `wishlist`, `addresses`, `orders`, `notifications`, `tryon/results/{job_id}`) verify `user_id` ownership strictly.
- **Input Validation:** Pydantic v2 schemas enforce strict types, bounds, Indian phone/PIN regex checks, and `extra="forbid"` on sensitive write models (preventing mass-assignment/role escalation).
- **Image Upload & SSRF Controls:** Styling and try-on endpoints validate MIME types, file sizes (5 MB default), magic bytes, Pillow decoding integrity, and pixel dimensions (`256px`–`6000px`). Remote garment/result downloads validate HTTPS-only URLs and block private/loopback/link-local IPs.
- **Privacy Controls:** Personal photographs are validated in memory, never saved permanently in PostgreSQL, and require explicit `consent_external_ai=true` for try-on requests. Temporary try-on results are served with `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, owner-only access, TTL cleanup, and immediate user deletion.
- **Payment & Webhook Integrity:** Checkout totals and inventory deductions are calculated strictly server-side inside DB transactions. Razorpay payment verification uses constant-time `hmac.compare_digest` HMAC-SHA256 checks plus authoritative payment amount/currency/order lookup via the Razorpay API. Webhooks verify the signature against the raw request body and persist every event in `webhook_events` for idempotency and out-of-order safety.
- **Rate Limiting:** Sensitive endpoints (`checkout`, `payments/verify`, `tryon/generate`) enforce rate limiting via Upstash Redis REST when configured, with automatic fallback to an in-memory sliding-window limiter.
- **Cron Protection & Secret Hygiene:** `POST /api/internal/notifications/retry` uses constant-time comparison against `CRON_SECRET` and fails closed (`503`) when unset. All secrets stay in backend env vars; `.gitignore` excludes `.env` and `.env.*` (keeping `.env.example`). Logs and error responses sanitize SMTP, Gemini, and payment details.

---

## Testing and Code Quality

Run these commands from the repository root:

### Backend Syntax Compilation
```bash
python -m compileall -q backend/app backend/scripts
```

### Read-Only Order & Inventory Reconciliation
```bash
cd backend
python scripts/reconcile_orders_inventory.py --stale-minutes 60
python scripts/reconcile_orders_inventory.py --json
```
Exits `0` when clean and `2` when discrepancies are detected. Strictly read-only — never mutates database records.

### Frontend Linting (Oxlint)
```bash
npm run lint
```

### Frontend Production Build (Vite)
```bash
npm run build
npm run preview
```

### Automated Test Note
No committed `pytest` test suite directory is currently checked into the repository; verification scripts are executed during development against mocked external services and live health endpoints.

---

## Deployment

### Vercel Multi-Service Configuration
[`vercel.json`](vercel.json) defines both services under one Vercel project:
- **`frontend`:** root `.`, framework `vite`
- **`backend`:** root `backend`, entrypoint `app.main:app`
- Rewrite order routes `/api(/.*)?` to `backend` before falling back `/(.*)` to `frontend`.

### Deployment Steps
1. Apply all SQL migrations (`001`–`007`) in order to your Supabase PostgreSQL database.
2. Configure production environment variables in Vercel Project Settings (**backend secrets must NOT have a `VITE_` prefix**):
   - Public frontend: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, optional `VITE_API_BASE_URL`
   - Backend core: `DATABASE_URL`, `SUPABASE_URL`, `GEMINI_API_KEY`
   - Optional services (when ready): `RAZORPAY_*`, `SMTP_*`, `EMAIL_FROM`, `UPSTASH_REDIS_REST_*`, `CRON_SECRET`, try-on provider keys
3. Deploy via Vercel CLI (after authenticating with `npx vercel login`):

```bash
npx vercel --prod --yes
```

4. Verify live health:
   - `GET https://styleculture.vercel.app/api/health`
   - `GET https://styleculture.vercel.app/api/health/database`
   - `GET https://styleculture.vercel.app/api/health/readiness`

---

## Current Project Status and Limitations

- **Demo catalog data:** The live catalog contains generated demonstration products (`is_demo = true`), sample variants, and sample inventory counts — **not** verified real supplier stock or guaranteed delivery SLAs.
- **Payments not yet active:** Razorpay integration is implemented in `TEST MODE` (`RAZORPAY_MODE=test`), but external Razorpay credentials and webhook registration are not yet configured in production.
- **Transactional emails not yet active:** Notification audit records are saved in PostgreSQL with `delivery_status = 'pending_email_config'` until SMTP credentials are configured.
- **Virtual Try-On deferred:** The UI studio, "AI Try On" product buttons, API endpoints, and replaceable provider layer are implemented, but no external try-on provider is connected and **Hugging Face ZeroGPU setup is currently deferred**.
- **Serverless rate limiting:** Without Upstash Redis configured, rate limiting uses a per-instance in-memory sliding window (best-effort in multi-instance serverless environments).
- **Pre-existing warnings:** `oxlint` reports a few unused-import warnings in `src/components/FullscreenMenu.jsx` and `src/pages/AboutUs.jsx`; Vite notes chunk size > 500 kB; FastAPI emits a Starlette deprecation warning for `HTTP_422_UNPROCESSABLE_ENTITY` in `backend/app/routes/style.py`.
- **Legacy folders retained:** `backend/app/ai/`, `backend/app/database/`, `backend/app/utils/`, `src/api/products.js`, `src/data/productsData.js`, and `netlify.toml` remain in the repo for backwards reference and are not used by the live Vercel/FastAPI flow.

---

## Future Improvements

- Connect a verified supplier feed / ERP inventory integration to replace demonstration catalog records.
- Complete Razorpay TEST mode validation and configure production SMTP email delivery + scheduled Vercel Cron retries.
- Configure and benchmark an external image-to-image Virtual Try-On provider (e.g., Hugging Face ZeroGPU, fal.ai, or Google Vertex AI) when ready.
- Add Upstash Redis for global multi-instance rate limiting.
- Add Cloudinary (or Supabase Storage) image uploads inside the Admin Console.
- Add committed automated backend (`pytest`) and frontend end-to-end test suites with GitHub Actions CI.
- Code-split large frontend bundles (Admin Console, AI Studio) for faster initial load times.

---

## Author

**Ayush Badola**
- GitHub: [https://github.com/ayushbadola74](https://github.com/ayushbadola74)

---

## License

No `LICENSE` file is currently present in this repository. All rights are reserved by the author unless and until an explicit license is added.
