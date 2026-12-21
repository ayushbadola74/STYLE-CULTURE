# STYLE CULTURE — Free Hosted AI Virtual Try-On (Hugging Face ZeroGPU)

This guide explains how to deploy STYLE CULTURE's **free hosted GPU** Virtual Try-On Space on **Hugging Face ZeroGPU** using **`fashn-ai/fashn-vton-1.5`** (**Apache-2.0 license**, commercially permissive) — requiring **zero paid APIs** and **zero local GPU**.

---

## 1. Model Selection & Commercial Licence Audit

| Model | Licence | Commercial Use? | ZeroGPU Fit | Decision |
| --- | --- | --- | --- | --- |
| **`fashn-ai/fashn-vton-1.5`** | **Apache-2.0** | **Yes** | ~972M params, ~2 GB weights, pixel-space MMDiT (`576×864`), runs smoothly in 8–12 GB+ VRAM | **Selected** |
| **Leffa** | MIT | Yes (check auxiliary tools like DensePose/SCHP) | Heavier preprocessing stack | Viable future alternative |
| **IDM-VTON** | CC-BY-NC-SA 4.0 | **No** (non-commercial) | Fits ZeroGPU | **Rejected** for commercial site |
| **CatVTON** | CC-BY-NC-SA 4.0 | **No** (non-commercial) | Fits ZeroGPU | **Rejected** for commercial site |
| **OOTDiffusion** | CC-BY-NC-SA 4.0 | **No** (non-commercial) | Fits ZeroGPU | **Rejected** for commercial site |

---

## 2. Verified Hugging Face ZeroGPU Eligibility & Free Quotas

Per Hugging Face ZeroGPU documentation:
- **Free Personal Account Eligibility:**
  - Verified email address
  - Personal account **older than 30 days** (organizations require Team/Enterprise)
  - Up to **2 free ZeroGPU Spaces** concurrently, using the **Gradio SDK**
- **Daily Free Quota (shared by the `HF_TOKEN` account, resets 24h after first daily use):**
  - **Unauthenticated:** ~2 GPU-minutes / day
  - **Free authenticated account (`HF_TOKEN`):** **~5 GPU-minutes / day**
  - **PRO (paid, optional):** ~40 GPU-minutes / day
- **Important billing/quota nuance:** ZeroGPU counts **reserved `@spaces.GPU(duration=...)` slot time** when a call errors or holds the slot. Our Space sets a tight `duration=60` seconds per call. Daily generation counts depend on actual measured execution time — STYLE CULTURE does **not** claim unlimited free generation or hardcode a fake daily count.

---

## 3. Step-by-Step Deployment (No Secrets in Chat)

### Step A — Create the Hugging Face ZeroGPU Space
1. Sign in to [Hugging Face](https://huggingface.co/) with a verified personal account (>30 days old).
2. Click **Spaces → Create new Space**:
   - **Space name:** e.g. `styleculture-tryon`
   - **License:** `apache-2.0`
   - **SDK:** **Gradio**
   - **Hardware:** **ZeroGPU** (`zero-a10g`)
   - **Visibility:** Public (or Private — works either way when `HF_TOKEN` is set in Vercel!)
3. Upload all 3 files from [`hf_space_tryon/`](file:///c:/7thsem/Ashish/hf_space_tryon/):
   - `app.py`
   - `requirements.txt`
   - `README.md`
4. Wait for the Space status to show **Running**. First request downloads `fashn-ai/fashn-vton-1.5` weights (~2 GB) into ephemeral Space storage and initializes `TryOnPipeline`.

### Step B — Create a Read-Only Access Token
1. Go to **Hugging Face → Settings → Access Tokens → Create new token** (Fine-grained / Read).
2. Copy the token (`hf_...`) directly into Vercel — **never paste it in chat or commit it to Git**.

### Step C — Configure Backend Environment Variables in Vercel Production
Add these **backend-only** variables (no `VITE_` prefix):

```env
TRYON_PROVIDER=huggingface
HF_SPACE_ID=your-hf-username/styleculture-tryon
HF_TOKEN=hf_your_token_here
HF_TRYON_API_NAME=tryon
HF_TRYON_TIMEOUT_SECONDS=120
# Optional shared 24h soft caps (0 = rely on HF's real ZeroGPU quota)
TRYON_DAILY_MAX_GENERATIONS=0
TRYON_DAILY_GPU_SECONDS_BUDGET=0
TRYON_DUPLICATE_COOLDOWN_SECONDS=20
```

Then redeploy Vercel Production (`npx vercel --prod --yes`).

---

## 4. Architecture & Endpoints

- Backend calls the Space using Gradio 5's **official REST API** via lightweight `httpx` (no heavy `gradio_client` bundle on Vercel):
  1. `POST {space}/gradio_api/upload` (uploads validated person & garment images privately)
  2. `POST {space}/gradio_api/call/tryon` (enqueues job, receives `event_id`)
  3. `GET {space}/gradio_api/call/tryon/{event_id}` (streams SSE events until `complete` or `error`)
  4. Downloads output image bytes securely with `Authorization: Bearer <HF_TOKEN>`
- **Admin Usage Visibility:** `GET /api/admin/tryon/usage` (admin JWT required) shows rolling 24h & 7d generation counts, quota-exhausted events, total & average measured GPU seconds, and recent job audit rows (no raw photos).
- **No local PC required:** Once the Space is running and Vercel env vars are set, customers generate try-on previews 24/7 with your computer switched off.
