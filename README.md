# LabelSense — AI Ingredient Analysis

LabelSense helps users inspect **Food**, **Cosmetics**, and **Supplements** labels using camera/photo scanning, barcode lookup, a seeded 502-item ingredient database, explainable Health Scores (0–100) with a live **Serving & Portion Simulator**, allergen alerts, English/Hindi/Marathi translations, voice input & audio summaries, AI chat, side-by-side product comparison, PDF reports, user accounts, and an admin dashboard.

---

## Requirements

- **Node.js 22.5 or newer** (LTS recommended — required for the built-in `node:sqlite` database and native TypeScript server execution; no C++ build tools needed)
- **npm** (included with Node.js)
- **Google Gemini API key** *(optional for browsing demo products & offline features; required for live label OCR, AI analysis, voice transcription, translation, and chat)*

Check your Node version:

```bash
node -v
```

---

## 1. Run Locally

### Option A: Windows (One-Click Launcher)

1. Install **Node.js 22 LTS** from [nodejs.org](https://nodejs.org/).
2. Double-click **`start.bat`** (or run `start.bat` in Command Prompt inside this folder).

`start.bat` automatically creates `.env` from `.env.example`, installs dependencies, builds the frontend if needed, and starts the app at **http://localhost:3000**.

### Option B: Mac / Linux / Windows Terminal

```bash
# 1. Install dependencies
npm install

# 2. Create your environment file
cp .env.example .env      # On Windows CMD: copy .env.example .env

# 3. Open .env and add your GEMINI_API_KEY (see Environment Variables below)

# 4. Run in development mode
npm run dev
```

Open **http://localhost:3000** in your browser.

### Run Locally in Production Mode

```bash
npm run build
NODE_ENV=production npm start
```

On Windows PowerShell:

```powershell
npm run build
$env:NODE_ENV="production"
npm start
```

---

## 2. Environment Variables

Copy `.env.example` to `.env` and set the values you need:

| Variable | Required? | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | For live AI | `""` | Server-side Google Gemini API key used for OCR, analysis, chat, translation, and voice TTS. **Never** prefix with `VITE_` or put it in frontend code. |
| `PORT` | No | `3000` | Port the Express server listens on (hosts like Render/Railway/Cloud Run set this automatically). |
| `SQLITE_DB_PATH` | No | `data/labelsense.sqlite` | File path where the SQLite database is stored. On cloud hosts, point this to a persistent volume (e.g., `/data/labelsense.sqlite`). |
| `ADMIN_EMAIL` | No | `""` | Email address automatically granted the `admin` role on backend startup when that account exists. |
| `ADMIN_SETUP_CODE` | No | `""` | One-time server-side passcode allowing the first admin account to be claimed securely. |
| `APP_URL` | No | `""` | Public HTTPS URL of your deployed app (optional for local use). |
| `NODE_ENV` | Production | `development` | Set to `production` when running the built app online. |
| `VITE_APP_NAME` | No | `LabelSense` | Public display name shown in the UI. |

> **Security tip:** `.env` and database files (`*.sqlite`, `*.db`, `data/`) are listed in `.gitignore` and `.dockerignore` so secrets and user data are never committed to Git.

---

## 3. Database Setup & Admin Account

LabelSense uses **SQLite** via Node.js 22's built-in `node:sqlite` module — there is no external database server to install and no manual SQL migration step.

### Automatic Initialization
On first startup, the server automatically:
1. Creates the database file at `SQLITE_DB_PATH` (default: `data/labelsense.sqlite`).
2. Creates all required tables (`users`, `sessions`, `scans`, `profile`, `family_members`, `ingredients`, `claim_checks`).
3. Seeds **502 ingredients** across Food (including 202 FSSAI additives), Cosmetics, and Supplements.

### Per-User Data Isolation
- Passwords are hashed on the backend.
- Every user sees only their own scan history, allergies, family profiles, and claim checks.
- Health-check endpoint: `GET /api/health` returns `{ ok: true, sqlite: true, geminiConfigured: ... }`.

### Setting Up Your Admin Account
The `/admin` dashboard lets admins add, edit, delete, and verify ingredients and view user & scan counts. Admin access is always verified on the backend.

1. Set **`ADMIN_EMAIL`** in `.env` (or your host's environment variables) to your email address (e.g., `ADMIN_EMAIL="you@example.com"`).
2. Restart the server.
3. Sign up or log in with that exact email address — your account will have `admin` access.
4. *(Optional)* Alternatively, set **`ADMIN_SETUP_CODE`** to a strong secret to allow claiming the very first admin account once via the setup code flow.

### Backing Up Your Database
Stop the server (or copy safely while idle) and back up the `.sqlite` file at `SQLITE_DB_PATH`. On cloud hosts, always attach a **persistent disk/volume** to `/data` so user accounts and scans survive redeploys.

---

## 4. Deploy Online

Because LabelSense runs a **Node.js + Express backend** (to keep `GEMINI_API_KEY` secret and store data in SQLite), deploy it on a host that supports Node.js 22+ and persistent storage.

### Option A: Render (Recommended — includes `render.yaml`)

1. Push this project to GitHub.
2. Go to [render.com](https://render.com) → **New +** → **Blueprint** (or **Web Service**).
3. Connect your GitHub repository — Render reads `render.yaml` automatically.
4. Add your secret environment variables:
   - `GEMINI_API_KEY` = your Google Gemini API key
   - `ADMIN_EMAIL` = your admin email
   - `ADMIN_SETUP_CODE` = optional setup passcode
5. Deploy! Render attaches a persistent 1 GB disk at `/data`, sets `SQLITE_DB_PATH=/data/labelsense.sqlite`, runs `npm install && npm run build`, starts the server, and monitors `/api/health`.

### Option B: Railway

1. Push this project to GitHub and create a new project on [railway.app](https://railway.app) from your repo.
2. Add a **Volume** mounted at **`/data`**.
3. Set these **Variables**:
   - `NODE_ENV` = `production`
   - `SQLITE_DB_PATH` = `/data/labelsense.sqlite`
   - `GEMINI_API_KEY` = your Google Gemini API key
   - `ADMIN_EMAIL` = your admin email
4. Railway detects Node 22 from `package.json` (or uses the included `Dockerfile`), builds with `npm run build`, and starts with `node server.ts`.
5. Generate a public HTTPS domain under **Settings → Networking**.

### Option C: Docker / Google Cloud Run

This repository includes a production-ready `Dockerfile` and `.dockerignore`.

Build and run with Docker locally:

```bash
docker build -t labelsense .
docker run -p 8080:8080 \
  -e GEMINI_API_KEY="your_real_key" \
  -e ADMIN_EMAIL="you@example.com" \
  -v $(pwd)/data:/data \
  labelsense
```

For Google Cloud Run, deploy from source or container image, set `GEMINI_API_KEY` and `ADMIN_EMAIL` in Cloud Run secrets/variables, and mount persistent storage (or GCS FUSE / external DB) if you need SQLite data to persist across container restarts.

### Option D: Direct Static Hosts (Vercel / Netlify)
Vercel and Netlify static/serverless deployments do **not** provide a persistent filesystem for SQLite files. If you want to host the frontend there, host `server.ts` on Render, Railway, or Cloud Run and proxy `/api/*` requests to that backend URL.

---

## 5. Useful Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start dev server (Express + Vite) at `http://localhost:3000` |
| `npm run build` | Build production frontend into `dist/` |
| `NODE_ENV=production npm start` | Start production Express + SQLite server serving `dist/` |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| `npm test` | Run all unit & SQLite backend tests |

---

## 6. Pre-Deployment Checklist

- [ ] `npm test` passes (102/102 tests)
- [ ] `npm run lint` passes with zero errors
- [ ] `npm run build` finishes cleanly and creates `dist/index.html`
- [ ] `GEMINI_API_KEY` is set on the server (never in `VITE_*` variables)
- [ ] Persistent disk/volume is mounted at `/data` with `SQLITE_DB_PATH=/data/labelsense.sqlite`
- [ ] `GET /api/health` returns `{"ok": true, "sqlite": true}`
- [ ] Public URL uses **HTTPS** (required by browsers for live camera and barcode scanning)
- [ ] Admin account tested on `/admin` and regular user isolation confirmed on `/history`

---

## Troubleshooting

- **Camera or barcode scanner says HTTPS is required**: Browsers block camera access on plain `http://` (except `http://localhost`). Use your host's HTTPS URL or upload a photo instead.
- **`SyntaxError` or `node:sqlite` not found**: Upgrade to **Node.js 22.5+** (`node -v`).
- **`Frontend build missing` message**: Run `npm run build` before starting with `NODE_ENV=production`.
- **AI features say unavailable**: Verify `GEMINI_API_KEY` is set in `.env` (or your cloud host's variables) and restart the server. Check `GET /api/health` — `geminiConfigured` should be `true`.
- **Hindi/Marathi characters in PDF downloads**: Standard built-in PDF fonts cannot render Devanagari glyphs. Users see a friendly notice advising them to switch to English for PDF export or use WhatsApp / Copy Text for exact Devanagari text.
- **Port 3000 already in use**: Set `PORT=3001` in `.env` and open `http://localhost:3001`.
