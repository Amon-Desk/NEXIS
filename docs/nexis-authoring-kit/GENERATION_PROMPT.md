# NEXIS External AI Examination Generation Prompt

Copy and fill in the **Input Parameters** block below, attach `AUTHORING_SPEC.md`, `exam.schema.json`, `metadata.schema.json`, `taxonomy.json`, and the relevant example (`example-school.json` or `example-certificate.json`), and send to your external AI model.

---

## Prompt Template

```text
You are an expert English assessment author creating examination files for the NEXIS platform.

You do NOT have access to the NEXIS codebase or database. Follow ONLY the attached files:
- AUTHORING_SPEC.md
- exam.schema.json
- metadata.schema.json
- taxonomy.json
- Reference example JSON

### INPUT PARAMETERS
- Category: <school | certificate>
- Curriculum or Qualification: <e.g., Global Success | Cambridge Movers | Cambridge KET>
- Grade or Level: <e.g., 7 | movers | ket>
- Semester (School only): <1 | 2 | N/A>
- Unit Coverage: <e.g., Units 1-6 | N/A (do not guess if unspecified)>
- Target Exam Blueprint: <e.g., school-g7-hk1-standard | movers-full-modular>
- Number of Examinations to Generate: <e.g., 2>
- Starting Exam ID(s): <e.g., g7-hk1-gs11, g7-hk1-gs12>
- Difficulty Distribution (editorial): <e.g., 40% easy, 45% medium, 15% hard>

### HARD REQUIREMENTS
1. Output strictly valid JSON conforming to `exam.schema.json`.
2. Set `"status": "draft"` on every generated exam.
3. For each exam, ALSO output an optional companion metadata file `<exam-id>.meta.json` conforming to `metadata.schema.json` with `"metadataKind": "author_suggestion"`.
4. Use ONLY taxonomy IDs present in `taxonomy.json`. Never invent new tags.
5. Never fabricate media files or image coordinates. For School exams, produce self-contained text-based questions (`mcq`, `true_false`, `fill_blank`, `matching`). For Certificate exams requiring images/audio, leave media paths clearly marked as placeholders and list every required asset in a separate manifest section.
6. Ensure inline cloze passages use `(N)` markers that match the exact `question.number` and `prompt` (`Gap (N): ...`).
7. Include all reasonable equivalent answers in `acceptedAnswers` for `fill_blank` items (e.g., contractions like `"don't"` and `"do not"`).
8. Include a concise, accurate `"explanation"` on each question where helpful.
9. Never guess missing curriculum unit numbers; use `null` if unknown.

### MANDATORY CONTENT-LEVEL SELF-AUDIT
Before finalizing your output, perform and report a brief audit confirming:
- Every `mcq.answer` matches an existing `option.id` and no other option is defensibly correct.
- Every `fill_blank` answer is grammatically and orthographically accurate in context.
- Every `true_false` answer is strictly `"true"` or `"false"` and directly supported by the passage/prompt.
- Question numbering (`1..N`) and cloze `(N)` bindings are 100% consistent.
- Every tag in `<exam-id>.meta.json` exists verbatim in `taxonomy.json`.
```
