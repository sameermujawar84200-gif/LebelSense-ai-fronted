# LabelSense — AI Packaged Food & FSSAI Ingredient Analysis

LabelSense helps shoppers and reviewers inspect packaged-food labels using Gemini Vision OCR, a local 202-item FSSAI INS additive reference, personalized allergen & dietary conflict detection, multilingual UI/speech (English, Hindi, Marathi), offline IndexedDB scan history, 3-product comparison, PDF/PNG exports, and installable PWA support.

## Features Overview

- **Scan & OCR Review**: Live camera capture, drag-and-drop image upload with client-side JPEG compression, `@zxing/browser` barcode scanning (`GET /api/barcode/:code`), and editable OCR review before AI analysis.
- **FSSAI + Gemini Hybrid Analysis**: Matches INS/E-numbers locally against `src/data/fssai.json` (202 additives) and merges Gemini Vision + localized text analysis via secure server routes in `server.ts`.
- **Explainable Health Score (0–100)**: Goal-aware scoring (`Balanced`, `Weight Loss`, `Diabetic-Friendly`, `Kids Safe`, `Gym / High Protein`), hidden-sugar detection, front-of-pack claim verification, and hidden allergen aliasing (e.g., `Casein -> Dairy/Lactose`).
- **Compare (2–3 Products)**: Side-by-side comparison of health score, harmful additives, added sugar, sodium, protein/fibre, allergens, winner highlight, and AI one-line verdict (`POST /api/gemini/compare-verdict`).
- **Offline IndexedDB History & Recharts Dashboard**: Persistent browser storage with search, score/safety/date/favorite filters, score trend area chart, safety ratio donut chart, and recurring caution/harmful additive bar chart.
- **PDF Report, PNG Share Card & Read-Aloud**: One-click formatted `jsPDF` download, canvas-generated PNG share card with Web Share API + copy-link fallback, and Web Speech API readout in `en-IN`, `hi-IN`, and `mr-IN`.
- **PWA & 1-Click Judge Demo Mode**: Installable offline app with 5 pre-analyzed packaged food products that work without internet or an API key.

## Security Note (API Key & Backend Proxy)

**Never expose your Gemini API key in client-side bundles in production.**
- All Gemini calls route through the Express backend in `server.ts`:
  - `POST /api/gemini/extract`
  - `POST /api/gemini/analyze`
  - `POST /api/gemini/explain`
  - `POST /api/gemini/ask`
  - `POST /api/gemini/compare-verdict`
  - `GET /api/barcode/:code`
- Set `GEMINI_API_KEY` as a server-side secret/environment variable. It is never logged or sent to the browser.

## Local Install, Test & Build Commands

```bash
npm install
npx --yes tsx --test src/utils/analysisLogic.test.ts src/utils/phase2Logic.test.ts src/utils/phase3Logic.test.ts
npm run lint
npm run build
NODE_ENV=production npm start
```

For local development:

```bash
npm run dev
```

## Deploying to Vercel or Netlify

Because Gemini requests are proxied through `server.ts` so `GEMINI_API_KEY` stays secret on the server:

### Vercel
1. Connect your repository in the **Vercel Dashboard** and keep the project root at `.`.
2. In **Project Settings > Environment Variables**, add:
   - `GEMINI_API_KEY` = your Google Gemini API key (mark **Sensitive**).
3. Configure Build Command: `npm run build` and Output Directory: `dist`.
4. To deploy the Express API endpoints (`/api/*`), expose `server.ts` via a Vercel Serverless Function entry (e.g., `api/index.ts` re-exporting the Express app) or host the Node server (`npm start`) on a Node-compatible host (Cloud Run / Render / Railway) and point `/api/*` rewrites in `vercel.json`.

### Netlify
1. Connect your repository in **Netlify** and set **Build command** to `npm run build` and **Publish directory** to `dist`.
2. Add `GEMINI_API_KEY` under **Site configuration > Environment variables** (server-side functions scope).
3. Wrap the Express `/api/*` router with `serverless-http` inside `netlify/functions/api.ts` and add a redirect rule `/api/* -> /.netlify/functions/api/:splat` in `netlify.toml` (or deploy `server.ts` on Cloud Run alongside the static frontend).

## Windows Desktop Option (Technocrat Demo)

Two fast options for running LabelSense as a standalone Windows desktop app at the Technocrat presentation booth:

1. **Zero-Config Windows Desktop PWA (Recommended)**:
   - Open the deployed HTTPS URL (or `http://localhost:3000`) in **Microsoft Edge** or **Google Chrome** on Windows.
   - Click the **Install App** button in the LabelSense header/Settings (or the browser address bar install icon).
   - Edge/Chrome creates a dedicated Windows Start Menu & Desktop shortcut that launches LabelSense in a standalone desktop window with offline Service Worker caching and 1-click Demo Mode enabled.
2. **Optional Electron Desktop Wrapper**:
   - Start or point to the built app (`npm run build && NODE_ENV=production npm start`) and wrap `http://localhost:3000` in a minimal Electron window:
   ```bash
   npm install -D electron
   # Run electron pointing to http://localhost:3000 inside a BrowserWindow(1440x900)
   ```

## Pre-Presentation 10-Point Test Checklist

1. Clear browser storage (`Settings -> Reset All App Data`), reload `/`, and verify the 4-step **Onboarding Tour** opens and saves `labelsense_tour_seen` on finish.
2. Click **Demo Mode (5 Products)** in History or Settings and confirm 5 pre-analyzed products appear in `/history` and populate all 3 charts in `/dashboard`.
3. Toggle Wi-Fi/Network **Offline** in DevTools and verify the Offline banner appears and saved history + 5 demo samples still open cleanly.
4. Open `/profile`, enable **Dairy / Lactose** and **Jain**, open *Wholegrain Oat Digestive Biscuits* or *Masala Instant Noodles*, and verify red hidden-allergen alerts (`Casein -> lactose`) trigger.
5. On `/result/:id`, switch **Health Goal Mode** (`Kids Safe` vs `Diabetic-Friendly`) and verify the 0–100 score and "Why This Score?" drivers recalculate immediately.
6. Tap any caution/harmful ingredient (`INS 319`, `INS 110`) to open the **AI Ingredient Explainer** drawer and send a follow-up question.
7. On `/scan`, test a sample **Barcode** (`8901058000238`) and an unknown barcode (`9999999999999`) to confirm graceful fallback to image scan.
8. On `/result/:id`, test **Read Aloud**, **Download PDF**, and **Share Card** (PNG preview + Copy Link).
9. On `/compare`, add a **3rd Product**, verify the Winner badge + lowest sugar/sodium highlights, and click **AI One-Line Verdict**.
10. Switch language across **English -> हिन्दी -> मराठी** and toggle **Dark Mode** across `/scan`, `/compare`, `/dashboard`, and `/settings`.

## 5 Likely Judge Questions & Short Answers

1. **How does LabelSense prevent hallucinated safety ratings from the LLM?**
   We never rely purely on raw LLM guesses: every ingredient string and INS/E-number is first matched deterministically against our local 202-item FSSAI dataset (`src/data/fssai.json`), and strict JSON schemas with retry validation govern every Gemini response.
2. **How is the 0–100 Health Score calculated? Is it a black box?**
   No—`utils/score.ts` uses an explicit transparent formula starting from a base of 90, adding/subtracting documented points for FSSAI additive safety ratings, hidden sugars, fiber/protein/sugar/sodium per serving, and Health Goal mode multipliers, rendered in the "Why This Score?" breakdown.
3. **Where is the Gemini API key stored, and is it safe in production?**
   The API key stays strictly on the backend (`server.ts` via `GEMINI_API_KEY`). All OCR, ingredient analysis, explainer Q&A, and compare-verdict requests go through `/api/gemini/*` proxy endpoints, so no secret ever ships in the client bundle.
4. **Does the app still work if booth Wi-Fi drops during the demo?**
   Yes. LabelSense installs as an offline-capable PWA backed by `vite-plugin-pwa` Service Worker caching and IndexedDB history storage, plus a 1-click **Demo Mode** that loads 5 complete pre-analyzed packaged foods without network or API calls.
5. **How does it catch allergens disguised under technical names?**
   Our allergen matcher maps user-selected allergies and diets against hidden ingredient aliases (such as `Casein`, `Whey`, `Ghee` for Lactose; `Semolina`, `Maida` for Gluten; `Maltodextrin`, `Invert Sugar Syrup` for hidden sugars) and cross-checks them regardless of phrasing.
