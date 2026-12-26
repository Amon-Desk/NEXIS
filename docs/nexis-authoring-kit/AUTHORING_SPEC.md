# NEXIS Portable Exam Authoring Specification

This specification is self-contained for external authors and AI models generating NEXIS examination JSON files without access to the NEXIS codebase.

## 1. Canonical Content Rule

- **ExamData JSON** (`exam.schema.json`) is the single authoritative source of question content, options, answers, instructions, passages, media references, coordinates, layouts, and scoring.
- Never invent a second exam format.
- Optional companion metadata suggestions may be provided in `<exam-id>.meta.json` (`metadata.schema.json`), using ONLY IDs from `taxonomy.json`. Author suggestions are **never** auto-verified during import.

## 2. Supported Examination Categories & Naming

| Category | `level` | Required Scope Fields | Naming Convention (`id`) |
| --- | --- | --- | --- |
| **School** | `"school"` | `category: "school"`, `grade` (`1–12`), `semester` (`1` or `2`) | `g<grade>-hk<semester>-<curriculum><nn>` (e.g. `g7-hk1-gs11`) |
| **Certificate** | `"starters" \| "movers" \| "flyers" \| "ket" \| "pet" \| "ielts"` | `category: "certificate"` | `<prefix>-<nn>` (e.g. `st-04`, `mv1-04`, `ket1-05`) |

- Every `id` MUST match `^[a-z0-9][a-z0-9_-]*$` and be globally unique within its `level`.
- Newly authored exams MUST set `"status": "draft"`.

## 3. Part Structure & Question Numbering

- `parts` is an ordered, non-empty array of `ExamPart` objects (`id`, `title`, `instruction`, `questions`).
- `question.id` MUST be unique across the entire exam (e.g. `<exam-id>-q01`).
- `question.number` MUST be sequential starting at `1`.
  - Standard questions increment by `points` (default `1`).
  - Coordinate questions (`image_pin_matching`, `image_color_drop`) span `K` display numbers equal to their scorable (non-example, non-distractor) items.

## 4. Supported Question Types & Answer Formats

1. **`mcq`**
   - `options`: array of `{ "id": "A", "text": "..." }` (at least 2 options; optional `imagePath`).
   - `answer`: exact matching `option.id` (case-sensitive).
2. **`true_false`**
   - `labels`: optional 2-tuple (e.g. `["True", "False"]`, `["Yes", "No"]`, `["✓", "✗"]`).
   - `answer`: strictly `"true"` or `"false"`.
3. **`fill_blank`**
   - `acceptedAnswers`: non-empty array of valid strings (graded case-insensitively after trimming). Include all reasonable British/American spelling variants, contractions (`"don't"`, `"do not"`), or punctuation-free equivalents where appropriate.
4. **`matching`**
   - `leftItems` & `rightItems`: arrays of `{ "id", "text" }`.
   - `answers`: object mapping every `leftItem.id` → correct `rightItem.id` (all-or-nothing scoring).
5. **`image_pin_matching`** *(Certificate YLE Listening Part 1)*
   - Requires `imagePath` on the question or parent part.
   - `labels`: `{ id, text, isExample? }`; `targets`: `{ id, x (0..100), y (0..100), note? }`; `answers`: map of tested/example `label.id` → `target.id`. Distractor labels are omitted from `answers`.
6. **`image_color_drop`** *(Certificate YLE Listening Part 4/5)*
   - Requires `imagePath` on the question or parent part.
   - `palette`: `{ id, label, hex ("#rrggbb") }`; `zones`: `{ id, x, y, w, h, kind ("color"|"text"|"both"), acceptedColors?, acceptedTexts?, isExample?, isDistractor? }`, with `x + w <= 100` and `y + h <= 100`.

### Optional `explanation`
- Any question may include an optional `"explanation": "..."` string.
- Explanations are shown ONLY after checking in Practice Mode or post-submission—never in Test Mode before submission.
- Keep explanations concise, factual, and strictly verified against the answer key.

## 5. Reading & Inline Cloze Structure

- **Reading Comprehension (`atomic`)**: put the full text in `part.passage` (English text only; do not place teacher notes in `part.passage`).
- **Inline Cloze (`atomic`)**:
  - Put numbered gap markers `(N)` in `part.passage` matching each `fill_blank` question's `number` (e.g. `To stay (4) ____ every day...`).
  - Optionally prepend `Word box: word1 | word2 | word3\n\n` at the top of `part.passage`.
  - Match each question prompt as `"Gap (N): Choose a word from the box."` (or concise gap prompt containing `(N)`).

## 6. Media & Coordinate Dependencies

- Media paths are relative object keys (e.g. `starters/st-01/l-p1/scene.jpg`, `movers/mv1-01/MOVERS1-1.m4a`) resolved from `public/` or Cloudflare R2.
- Never reference non-existent assets in published exams.
- Never fabricate pixel/percent coordinates (`x`, `y`, `w`, `h`) without inspecting the actual image.

## 7. Atomic vs. Composable Modules

- **`atomic` (must stay intact)**: Reading comprehension, Cloze passages, Listening parts, YLE picture/coordinate tasks, matching tasks, or any part sharing passages, images, or audio.
- **`composable` (individual questions may be recombined)**: Independent text-only Pronunciation, Word Stress, Vocabulary & Grammar MCQ, Verb Forms, Word Forms, Sentence Rearrangement, and Sentence Transformation sections where all questions share uniform instructions, rendering, and scoring.
- When structural dependencies are uncertain, default to **`atomic`**.

## 8. Controlled Metadata & Classification

- Use ONLY machine-readable IDs from `taxonomy.json` (e.g. `grammar.tense.present-simple`, `phonetics.pronunciation.ed-ending`, `reading.comprehension`).
- Never invent new tags.
- `difficulty` (`easy`, `medium`, `hard`, `unclassified`) is a provisional editorial estimate.
- Never guess missing `unit` metadata; leave `unit: null` if not explicitly known.

## 9. Content Quality Checklist (Self-Audit)

Before outputting any exam file, verify:
1. Valid JSON matching `exam.schema.json`.
2. Every `mcq.answer` exists in `question.options[].id` and has exactly one unambiguous correct option.
3. Every `fill_blank.acceptedAnswers` includes valid equivalent forms (e.g. contractions/capitalization variants where relevant) and matches the prompt grammatically.
4. No duplicate `question.id`, no skipped `question.number`, no orphaned cloze `(N)` markers.
5. `status` is `"draft"`.

## 10. Validation & Import Procedure

Run from `esl-exam-web/`:

```bash
# 1. Batch import externally authored JSON (+ optional *.meta.json)
npm run import:exams -- path/to/authored-folder

# 2. Validate all exams in data/exams/
npm run validate:exams

# 3. Audit retroactive tagging & blueprint feasibility
npm run audit:question-bank

# 4. Sync approved registry to Supabase (after applying supabase/migrations/20261226_modular_question_bank.sql)
npm run sync:question-bank
```
