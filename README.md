# STYLE CULTURE

AI-powered personal styling and budget-based fashion platform built with React, Vite, Tailwind CSS v3, and a FastAPI backend.

> **Current Status (Phase 0):** Project hygiene and configuration complete. The frontend currently runs standalone (using live DummyJSON product data and `localStorage` for saved looks/favorites) while the FastAPI backend prototype is available under `backend/`. Backend integration, MongoDB persistence, and authentication are planned for subsequent phases.

## Tech Stack

- **Frontend:** React 19, Vite 5, Tailwind CSS 3, PostCSS, Autoprefixer, Lucide React, Canvas Confetti
- **Linting:** Oxlint
- **Backend:** Python 3.10+, FastAPI, Uvicorn, Pydantic (prototype)
- **Deployment Target:** Vercel (frontend)

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── ai/gemini_stylist.py
│   │   ├── database/seed_data.py
│   │   ├── utils/budget_optimizer.py
│   │   └── main.py
│   └── requirements.txt
├── public/
├── src/
│   ├── api/
│   ├── components/
│   ├── data/productsData.js
│   ├── pages/
│   ├── services/api.js
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── .env.example
├── tailwind.config.js
├── vercel.json
└── vite.config.js
```

## Prerequisites

- **Node.js** 18+ and **npm**
- **Python** 3.10+ (for the backend)

## Environment Setup

Copy `.env.example` to `.env` and fill in values as needed (never commit `.env`):

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Key variables:

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Optional frontend API base URL (local dev proxies `/api` to `http://127.0.0.1:8000`) |
| `GEMINI_API_KEY` | Google Gemini API key for AI styling analysis |
| `MONGODB_URI` | MongoDB connection string (planned for Phase 1) |
| `CLOUDINARY_CLOUD_NAME` / `API_KEY` / `API_SECRET` | Cloudinary media storage credentials (planned) |
| `JWT_SECRET` | Secret key for JWT signing (planned) |

## Frontend Setup

```bash
npm install
npm run dev
```

Available scripts:

- `npm run dev` — Start Vite dev server (proxies `/api` to `http://127.0.0.1:8000`)
- `npm run lint` — Run Oxlint
- `npm run build` — Build production bundle to `dist/`
- `npm run preview` — Preview production build locally

## Backend Setup

Create a virtual environment, install dependencies, and run FastAPI from `backend/app`:

```bash
python -m venv .venv
```

Activate the virtual environment:

- **Windows PowerShell:** `.\.venv\Scripts\Activate.ps1`
- **macOS/Linux:** `source .venv/bin/activate`

Install packages and start the server:

```bash
pip install -r backend/requirements.txt
cd backend/app
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Interactive API docs will be available at `http://127.0.0.1:8000/docs`.

> **Note:** Backend imports currently expect `backend/app` as the working directory. Package-relative `app.main:app` imports and database persistence will be refactored in Phase 1.

## Deployment

Vercel is the configured deployment target for the frontend (`vercel.json`).
