# NEXIS // WORKSHOP

Personal Windows desktop content production application for the NEXIS examination ingestion pipeline.

## Architecture

- Isolated Electron desktop application located at `tools/workshop/` inside `esl-exam-web/`.
- Excluded from Next.js builds (`tsconfig.json`, `eslint.config.mjs`) and Vercel deployments (`.vercelignore`).
- Secure Electron process separation: `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, restricted `contextBridge` preload, IPC origin validation, safe subprocess execution (`shell: false`), and zip-slip protection.
- Local persistent JSON project manifests stored under `%APPDATA%\nexis-workshop\workspace\` (or an owner-selected workspace directory). No new database.

## External Runtime Requirements

The packaged Windows executable does **not** bundle the NEXIS repository or external runtimes. Running pipeline operations requires:

1. **NEXIS Repository** (`esl-exam-web`) selected during initial setup or in Settings.
2. **Node.js** (v20+ / v22+ / v26+) available on `PATH` for `import:exams`, `build:catalog`, `validate:exams`, `audit:question-bank`, `sync:question-bank`, `upload-r2.mjs`, and compilers.
3. **Python 3** with `scripts/requirements-pdf.txt` (`pymupdf`, `Pillow`) for Certificate PDF text-first inspection, `pdf_prep.py`, and series page exporters.
4. **Wrangler** (repo devDependency or global CLI) authenticated with Cloudflare for R2 uploads (`upload-r2.mjs`).
5. **Local `.env.local`** inside the NEXIS repository for R2 verification (`NEXT_PUBLIC_MEDIA_BASE_URL`) and Supabase Question Bank sync (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`). Credentials are never embedded in Workshop or displayed in logs.

## Commands

Run from `esl-exam-web/tools/workshop/`:

```powershell
# Install dependencies (first time)
npm install

# Type-check
npm run typecheck

# Run automated tests
npm test

# Launch in development mode (Vite HMR + Electron window)
npm run dev

# Build and launch production Electron bundle locally
npm start

# Package Windows portable executable + NSIS installer into release/
npm run dist:win
```
