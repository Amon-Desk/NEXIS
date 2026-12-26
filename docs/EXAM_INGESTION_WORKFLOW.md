# NEXIS Examination Content Ingestion Workflow

This document defines the production-oriented examination ingestion architecture for `esl-exam-web`. All commands and file paths reflect the current codebase.

## 1. Canonical Content & Metadata Model

- **`ExamData` JSON** (`data/exams/<level>/<id>.json`, typed in `src/types/exam.ts` and validated against `docs/nexis-authoring-kit/exam.schema.json`) is the **single authoritative content format**.
- **Classification metadata** (optional author suggestions in `<exam-id>.meta.json` conforming to `docs/nexis-authoring-kit/metadata.schema.json`, or Question Bank records indexed by `src/lib/modular/tagger.ts` and synced to Supabase) is **derived or imported classification information only** — never a competing content source.
- All tags must use controlled IDs from `docs/nexis-authoring-kit/taxonomy.json`. Author metadata suggestions are never auto-verified during import.

---

## 2. Two Supported Ingestion Paths

### Path A — Certificate Examinations (`starters`, `movers`, `flyers`, `ket`, `pet`, `ielts`)

```text
Original PDF, audio & answer keys (raw images/)
  → PDF preparation (text extraction, OCR if needed, essential visual/audio export)
  → R2 Asset Registry manifest generation & HTTP verification
  → Deterministic compilation into ExamData JSON (data/exams/<level>/<id>.json)
  → Catalog rebuild & preflight validation
  → Question Bank audit & Supabase synchronization
  → Studio review (coordinates, text/OCR verification, publish sign-off)
```

### Path B — School Examinations (`school`: grades 1–12, semesters 1–2)

```text
Curriculum & examination content
  → Portable Authoring Kit (docs/nexis-authoring-kit/)
  → ExamData JSON (+ optional <exam-id>.meta.json)
  → Batch import dry-run & commit (npm run import:exams)
  → Catalog rebuild & preflight validation
  → Question Bank audit & Supabase synchronization
  → Studio review (editorial & metadata verification, publish sign-off)
```

---

## 3. Rendering Policy & Mandatory Text-First Authoring Preference

**Distinguish PDF-first ingestion from text-first presentation.** Ingesting from a source PDF does not mean rendering the whole exam as page images.

Whenever both native text and scanned examination pages are viable, **always prioritize native text** using this strict rendering hierarchy:

1. **Structured native text** extracted directly from the source PDF.
2. **Verified OCR text** when direct text extraction is unavailable.
3. **Native text combined with essential cropped visual assets**.
4. **Full-page reference images** only when the preceding approaches are unsuitable.

### Presentation Rules
- **Use native components** for passages (`part.passage`), instructions, questions, answer options, word banks, dialogues, inline cloze gaps `(N)`, and tables whenever possible.
- **Reserve image-based rendering** for content that genuinely requires visual information:
  - Charts and diagrams.
  - Maps.
  - Photographs and illustrations.
  - YLE picture-based tasks.
  - Coordinate-based matching (`image_pin_matching`) and coloring (`image_color_drop`) activities.
- **Never use screenshots of text** merely to reduce authoring effort or AI token consumption.
- **Preserve assessment fidelity:** Keep original wording, numbering, paragraph structure, and assessment-relevant formatting verbatim. Never invent missing source text or assessment content.
- **Full-page images as optional reference/fallback:** Retain exported full-page images (`part.imagePath` / `part.imagePaths`) as optional reference assets or fallback content (rendered in `DualPaneLayout` when present), not as the default presentation for text-viable exams.
- **Preserve structural dependencies:**
  - Keep atomic Listening-paper dependencies intact (audio files, timestamps, and cross-part groupings checked by `audit:question-bank`).
  - Preserve YLE interactive images and coordinate configurations (`labels`/`targets` for `image_pin_matching`, `palette`/`zones` for `image_color_drop`).
- **Unreadable scans:** If reliable text extraction is impossible, retain the original image and flag the part/exam for manual review. Readability, responsive behavior, and assessment accuracy take priority over authoring convenience.

---

## 4. Standard Commands & Execution Order

Run all commands from `esl-exam-web/`.

### Step 1 — PDF Preparation, Text Extraction & Media Export *(Certificate)*

- **General PDF preparation & text/AI-pack extraction** (`scripts/pdf_prep.py`):
  ```powershell
  python scripts/pdf_prep.py scan --level <level> --pdf "raw images/<exam>.pdf" --keys "raw images/<keys>.pdf" --audio-dir "raw images/<audio>"
  # Review work/<level>/plan.json and contact sheet, then run:
  python scripts/pdf_prep.py run --plan work/<level>/plan.json
  ```
  Writes read-only source extracts (`exam.pdf`, `keys.pdf`, `text.txt`, `media-manifest.json`) to `work/<level>/ai-pack/<exam-id>/`, uploadable media to `work/<level>/r2/`, and local-only grid overlays to `work/<level>/_ai_grid/`.

- **Series-specific page/audio & manifest exporters** (export clean assets to `public/<level>/<examId>/` and emit Asset Registry manifests to `work/<level>/manifests/<examId>.manifest.json`):
  ```powershell
  python scripts/export-movers-pages.py
  python scripts/export-flyers-pages.py
  python scripts/export-ket-pages.py
  python scripts/export-ielts19-pages.py
  ```

### Step 2 — R2 Upload & Verification *(Certificate)*

```powershell
node scripts/upload-r2.mjs --bucket nexis-media --manifest-dir work/<level>/manifests --verify
```
Uploads every declared asset via `npx wrangler r2 object put --remote`, verifies reachability via HTTP `HEAD` against `NEXT_PUBLIC_MEDIA_BASE_URL`, and writes `verified: true` back into each manifest. Single-file form: `--manifest work/<level>/manifests/<examId>.manifest.json`. Supports `--dry-run` and `--only-unverified`.

### Step 3 — Deterministic Compilation *(Certificate)*

- **Golden Template compiler** (`src/lib/pipeline/compiler.ts` + `src/lib/pipeline/templates.ts`):
  ```powershell
  node --import ./tests/register-paths.mjs scripts/compile-ket.mjs
  ```
- **Series-specific deterministic compiler** (e.g. IELTS Academic 19):
  ```powershell
  node scripts/compile-ielts19.mjs
  ```
- **Apply verified reference-page manifest to existing exam JSONs** (preserves existing answers, coordinates, and metadata):
  ```powershell
  node scripts/apply-asset-manifest.mjs --manifest-dir work/<level>/manifests
  ```

### Step 3 (Alternative) — Batch Import *(School & Pre-Authored JSONs)*

Prepare `<exam-id>.json` (and optional `<exam-id>.meta.json`) using `docs/nexis-authoring-kit/AUTHORING_SPEC.md` and `GENERATION_PROMPT.md`, then run:

```powershell
# 1. Dry-run validation first (writes nothing)
npm run import:exams -- <file-or-dir> --dry-run

# 2. Import as draft, rebuild catalog, and sync Question Bank to Supabase
npm run import:exams -- <file-or-dir> --sync-db
```
- Pass `--overwrite` **only** when replacing existing exam files is explicitly authorized.
- `import:exams` automatically validates schema, duplicate IDs, answer integrity, coordinates, and `buildExamHealthReport`, forces `status: "draft"`, indexes modules via `tagExam`, validates any companion `.meta.json` tags against `taxonomy.json`, rebuilds `data/catalog/`, and optionally syncs Supabase.

### Step 4 — Catalog, Validation, Audit & Question Bank Sync

Run in order after Certificate compilation (or after any direct JSON update; `import:exams` already runs `build:catalog` and optional sync):

```powershell
npm run build:catalog
npm run validate:exams
npm run audit:question-bank
npm run sync:question-bank
```

- `npm run build:catalog` (`scripts/build-catalog.mjs`): regenerates `data/catalog/<level>.json` from `data/exams/<level>/*.json` and runs crop checks.
- `npm run validate:exams` (`scripts/validate-exams.mjs`): validates part/item counts, unique IDs, answer keys, interactive pin/color configs, placeholder prompts, and local asset existence under `public/`.
- `npm run audit:question-bank` (`scripts/audit-question-bank.ts`): audits taxonomy coverage, `atomic` vs `composable` module classification, blueprint compilation feasibility, and Listening paper asset/timing dependencies.
- `npm run sync:question-bank` (`scripts/sync-question-bank.ts`): idempotently syncs Controlled Taxonomy, Blueprints, and Question Bank metadata to Supabase PostgreSQL while preserving manually verified classifications.

---

## 5. Ingestion Safety Rules

1. **Preserve existing examinations:** Never overwrite or delete existing `data/exams/<level>/<id>.json` files without explicit authorization (`--overwrite`).
2. **Reject duplicate IDs:** Every `(level, id)` pair must be globally unique across the batch and existing catalog.
3. **Preserve original source assets:** Treat `raw images/` and original PDFs/audio as read-only inputs.
4. **Validate before handoff:** Every exam must pass answer-key, coordinate, health-report, and media-existence validation before review.
5. **Draft by default:** All newly imported examinations are registered with `"status": "draft"`.
6. **No auto-verification of metadata:** Author metadata suggestions and heuristic tags remain unverified until reviewed.
7. **No premature publishing:** Never switch an exam to `"published"` before required editorial and Studio review is complete.
8. **No automatic git commit or deploy:** Leave version control commits, pushes, and production deployments to explicit human approval.

---

## 6. Scoped File Access for Automated Agents (Cline)

To stay fast while supporting end-to-end ingestion, avoid repository-wide scans, `node_modules`, `.next`, `.agents`, and build outputs, while allowing targeted reads inside:

- `docs/EXAM_INGESTION_WORKFLOW.md` and `docs/nexis-authoring-kit/`
- `work/<level>/manifests/` and `work/<level>/ai-pack/`
- Explicitly selected source examination directories (e.g. `raw images/<book>/`)
- Relevant scripts under `scripts/`

---

## 7. Remaining Manual Steps

The pipeline automates export, R2 upload/verification, compilation, catalog generation, validation, and Question Bank sync. The following steps remain intentionally manual:

1. **YLE Interactive Coordinates:** Placing and verifying pin targets (`image_pin_matching`) and color/text zones (`image_color_drop`) visually in the Teacher Studio Coordinate Editor (`src/components/studio/StudioCoordinateEditor.tsx`). Never fabricate coordinates without inspecting the actual image.
2. **Text Extraction & OCR Review:** Verifying extracted or OCR'd passages, tables, punctuation, cloze `(N)` alignments, and any pages flagged as unreadable before publishing.
3. **Subjective Assessment Configuration:** Reviewing long-form writing prompts (`optionStyle: "long_form_writing"`, minimum word counts, manual grading placeholders/rubrics such as IELTS Writing Task 1/2, KET email/story, Flyers story) and verifying grading behavior in Studio.
4. **Editorial Sign-Off & Publishing:** Reviewing `needs_review` modules, verifying taxonomy classifications, promoting `status` from `"draft"` to `"published"`, and performing git commit/deploy.
