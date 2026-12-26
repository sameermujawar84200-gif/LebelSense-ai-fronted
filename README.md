# LabelSense-AI

**LabelSense AI** is a full-stack web app for analyzing **Food**, **Cosmetics**, and **Supplements** product labels. Users can scan labels with a camera, upload photos, look up barcodes, inspect ingredient safety against a seeded 502-item database, explore a live **Serving & Portion Simulator**, receive allergen alerts, switch between **English, Hindi, and Marathi**, listen to audio summaries, chat with AI about any label, compare products side by side, and export PDF reports.

It also includes user authentication with hashed passwords, strict per-user data isolation, and a backend-enforced admin dashboard for managing ingredients and viewing users and scan counts.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Recharts, i18next (`en` / `hi` / `mr`), jsPDF, ZXing Barcode Scanner, Vite PWA
- **Backend**: Node.js 22+, Express 4, SQLite (`node:sqlite` built into Node 22 — no native build tools needed), `@google/genai` (server-side Gemini proxy)
- **Testing**: Built-in `node:test` runner via `tsx`

---

## Project Structure

```text
LabelSense-AI/
├── frontend/
│   ├── index.html                    # App entry HTML ("LabelSense AI")
│   ├── public/                       # PWA icons & demo product images
│   └── src/
│       ├── assets/                   # Static images bundled/copied into dist/
│       ├── components/               # Reusable feature-specific UI components
│       │   ├── Navbar.tsx
│       │   ├── LanguageSelector.tsx  # English, Hindi & Marathi switcher
│       │   ├── FssaiLicenseVerifier.tsx # 14-digit FSSAI license check & FoSCoS link
│       │   ├── AllergenAlertCard.tsx # Allergy warnings & dietary alerts
│       │   ├── TrafficLightBadge.tsx # Green/yellow/red safety rating badge
│       │   ├── IngredientBreakdown.tsx # Detailed INS/additive explanations
│       │   ├── HealthierAlternatives.tsx # Better food option suggestions
│       │   ├── CameraCapture.tsx
│       │   ├── ImageDropzone.tsx
│       │   ├── BarcodeScanner.tsx
│       │   ├── HealthScoreGauge.tsx
│       │   ├── ServingPortionSimulator.tsx
│       │   ├── NutritionBars.tsx
│       │   ├── WhyThisScorePanel.tsx
│       │   ├── ChatAssistant.tsx
│       │   ├── SpokenSummaryCard.tsx
│       │   └── ui/                   # Design system primitives
│       ├── context/                  # AuthContext, AssistantContext
│       ├── data/                     # fssai.json (202), cosmetics.json, supplements.json
│       ├── hooks/                    # Profile, scan history, theme, voice, PWA hooks
│       ├── i18n/                     # English, Hindi & Marathi localization modules
│       │   ├── locales/              # en.json, hi.json, mr.json
│       │   ├── analysis.ts
│       │   ├── categories.ts
│       │   ├── comparison.ts
│       │   ├── dashboard.ts
│       │   ├── errorsAndSimulator.ts
│       │   ├── features.ts
│       │   └── uiCopy.ts
│       ├── pages/                    # Route-level screens (Landing, Scan, Result, Ask AI, Compare, Admin, etc.)
│       ├── services/                 # API helper modules
│       │   ├── apiClient.ts          # AI, OCR, barcode, chat, translation & TTS client
│       │   ├── backendApi.ts         # Auth, scans, profile, admin & claim-check API client
│       │   └── mockAnalysisService.ts
│       ├── styles/                   # Theme tokens
│       ├── types/                    # Shared TypeScript interfaces
│       └── utils/                    # Pure scoring, OCR, PDF, validation & unit tests
├── backend/
│   ├── package.json                  # Backend dependencies & scripts
│   ├── server.ts                     # Express entry point (CORS, dotenv, security headers, Vite / dist)
│   ├── config/
│   │   ├── database.ts               # SQLite schema, 502-item seeding & parameterized queries
│   │   └── auth.ts                   # Password hashing, session tokens & input validators
│   ├── data/
│   │   └── fssaiAdditives.ts         # Indian FSSAI license checks & INS additive rules
│   ├── middleware/
│   │   └── authMiddleware.ts         # requireAuth, requireAdmin, rate limiting & validation
│   ├── services/
│   │   ├── geminiAnalyzer.ts         # Gemini OCR cleanup, prompt builder & additive context
│   │   └── geminiClient.ts           # Gemini SDK client, model fallback & error helpers
│   ├── routes/
│   │   ├── authRoutes.ts             # /api/auth/* & /api/admin/claim
│   │   ├── scanRoutes.ts             # /api/scans*, /api/profile, /api/ingredients, /api/claim-checks
│   │   ├── adminRoutes.ts            # /api/admin/* (backend-checked admin role)
│   │   └── analysisRoutes.ts         # /api/analysis/fssai-check, /api/gemini/*, /api/barcode/:code, /api/off/search
│   ├── controllers/
│   │   ├── authController.ts         # Signup, login, logout, session & admin bootstrap
│   │   ├── scanController.ts         # Per-user scans, profile & claim check handlers
│   │   ├── adminController.ts        # Admin overview, users & ingredient CRUD/verification
│   │   └── ingredientController.ts   # Gemini vision/OCR, analysis, chat, TTS & barcode lookups
│   ├── types/
│   │   └── node-sqlite.d.ts
│   └── tests/
│       ├── database.test.ts          # SQLite isolation, auth & admin RBAC tests
│       └── fssaiAndAnalyzer.test.ts  # FSSAI & Gemini analyzer unit tests
├── server.ts                         # Root entry point forwarding to backend/server.ts
├── vite.config.ts                    # Vite configured with root: 'frontend', outDir: '../dist'
├── tsconfig.json                     # TypeScript config covering frontend/ and backend/
├── Dockerfile                        # Production container build (Node 22 Slim)
├── render.yaml                       # Render deployment blueprint with persistent SQLite disk
├── start.bat                         # One-click Windows launcher
├── .env.example                      # Sample environment variables
└── package.json                      # Root scripts (dev, build, start, lint, test)
```

---

## Requirements

- **Node.js 22.5 or newer** (LTS recommended — required for built-in `node:sqlite`)
- **npm** (included with Node.js)
- **Google Gemini API key** *(optional for browsing demo items and offline features; required for live OCR, AI analysis, voice transcription, translation, and chat)*

---

## Local Setup

### Quick Start (Windows)

Double-click **`start.bat`** (or run it in Command Prompt). It creates `.env` if missing, installs dependencies, builds the frontend, and starts **LabelSense AI** on **http://localhost:3000**.

### Standard Setup (Mac / Linux / Windows Terminal)

```bash
# 1. Install dependencies
npm install

# 2. Copy the environment template
cp .env.example .env      # Windows CMD: copy .env.example .env

# 3. Add your GEMINI_API_KEY inside .env (server-side only)

# 4. Start the development server (frontend + backend together)
npm run dev
```

Open **http://localhost:3000** in your browser.

### Production Build Locally

```bash
npm run build
NODE_ENV=production npm start
```

---

## Environment Variables

Configure these in `.env` (never commit `.env` or prefix secret keys with `VITE_`):

| Variable | Required? | Default | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | For live AI | `""` | Server-side Google Gemini API key. |
| `PORT` | No | `3000` | Port the Express server listens on. |
| `SQLITE_DB_PATH` | No | `data/labelsense.sqlite` | Path to the SQLite database file (use `/data/labelsense.sqlite` on cloud hosts with a persistent volume). |
| `ADMIN_EMAIL` | No | `""` | Email automatically granted the `admin` role on startup. |
| `ADMIN_SETUP_CODE` | No | `""` | Optional server-side passcode for claiming the first admin account. |
| `APP_URL` | No | `""` | Public origin allowed for CORS when frontend and backend are hosted separately. |
| `NODE_ENV` | Production | `development` | Set to `production` to serve the built `dist/` bundle. |
| `VITE_APP_NAME` | No | `LabelSense AI` | Public display name in the UI. |

---

## Database & Admin Setup

- **Automatic Setup**: On first start, `backend/config/database.ts` creates the SQLite file at `SQLITE_DB_PATH`, builds all tables (`users`, `sessions`, `scans`, `profile`, `family_members`, `ingredients`, `claim_checks`), and seeds **502 ingredients** across Food, Cosmetics, and Supplements.
- **Health Check**: Visit `GET /api/health` to confirm `{ "ok": true, "service": "LabelSense AI", "sqlite": true, "geminiConfigured": true }`.
- **Admin Dashboard (`/admin`)**: Set `ADMIN_EMAIL` in `.env` to your email, restart the server, and sign in with that account. Alternatively, set `ADMIN_SETUP_CODE` to claim the first admin account securely.

---

## Deploy Online

Because **LabelSense AI** runs a Node.js + Express backend with SQLite, deploy it on a host supporting Node 22+ and a persistent disk/volume:

1. **Render (One-Click Blueprint)**: Push to GitHub → Render → **New + → Blueprint**. `render.yaml` configures `npm install && npm run build`, starts `backend/server.ts` via `server.ts`, monitors `/api/health`, and mounts a persistent `/data` disk for SQLite. Add `GEMINI_API_KEY` and `ADMIN_EMAIL` in Render's environment settings.
2. **Railway**: Connect your GitHub repo, mount a **Volume** at `/data`, set `NODE_ENV=production`, `SQLITE_DB_PATH=/data/labelsense.sqlite`, `GEMINI_API_KEY`, and `ADMIN_EMAIL`, then generate a public HTTPS domain.
3. **Docker / Google Cloud Run**:
   ```bash
   docker build -t labelsense-ai .
   docker run -p 8080:8080 \
     -e GEMINI_API_KEY="your_real_key" \
     -e ADMIN_EMAIL="you@example.com" \
     -v $(pwd)/data:/data \
     labelsense-ai
   ```

> **Note:** Live camera and barcode scanning require **HTTPS** on deployed sites (`http://localhost` works during local development).

---

## Useful Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start development server (Express + Vite) |
| `npm run build` | Build production frontend into `dist/` |
| `npm start` | Start server with `node server.ts` |
| `npm run lint` | Run TypeScript type check across `frontend/` and `backend/` |
| `npm test` | Run all unit & SQLite backend tests |
