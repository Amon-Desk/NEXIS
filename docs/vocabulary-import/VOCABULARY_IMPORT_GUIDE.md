# NEXIS Vocabulary Bulk Import Guide

This guide describes how teachers prepare, validate, ingest, review, and publish vocabulary lists into the unified **NEXIS Vocabulary Bank**.

## Supported Formats
- **CSV** (`.csv`, UTF-8 recommended, RFC-4180 quoted commas supported)
- **Excel** (`.xlsx`, static cell values read from the first worksheet; macros and formula evaluation are never executed)
- **JSON** (`.json`, array of objects or `{ "set": {...}, "entries": [...] }`)

## Columns (`vocabulary-template.csv`)

| Column | Required | Description |
|---|---|---|
| `word` | **Yes** | English word, multiword phrase, or phrasal verb |
| `meaning_vi` | **Yes** | Vietnamese meaning (diacritics preserved) |
| `part_of_speech` | No | e.g. `noun`, `verb`, `adjective`, `phrasal verb` (used for sense distinction) |
| `definition_en` | No | Optional English definition |
| `example` | No | Optional example sentence |
| `ipa` | No | Optional IPA pronunciation (e.g. `/ˈpæsɪndʒər/`) |
| `topic` | No | Optional per-row override for Certificate Topic |
| `subtopic` | No | Optional per-row Certificate Subtopic |
| `unit` | No | Optional per-row override for School Unit |
| `source` | No | Optional textbook / exam source reference |
| `audio_ref` | No | Optional R2 object key (e.g. `vocab/pet/audio/word.mp3`) or HTTPS URL |
| `image_ref` | No | Optional R2 object key or HTTPS URL |

> Only `word` and `meaning_vi` are required. Lists without pronunciation, examples, definitions, or audio are fully accepted.

## Workflow: Spreadsheet → WORKSHOP → STUDIO → HUB

1. **Apply Migration (one-time)**: Ensure `supabase/migrations/20261229_unified_vocabulary_bank.sql` is applied to your Supabase project.
2. **Prepare File**: Export your vocabulary table using `docs/vocabulary-import/vocabulary-template.csv` headers.
3. **Dry-Run Validation** (writes nothing to Supabase):
   - In **NEXIS // WORKSHOP**: Create a **Vocabulary Bulk Import** project, choose `Certificate` or `School` classification once at batch level, attach your `.csv`/`.xlsx`/`.json`, and run **Dry-Run Validation & Preview**.
   - Or via CLI:
     ```powershell
     npm run import:vocab -- path\to\list.xlsx --category=school --grade=8 --semester=1 --curriculum="Global Success" --unit="Unit 3" --set-title="Teenagers" --dry-run
     ```
4. **Confirm Draft Ingestion**: Review diagnostics (`new_entry`, `existing_match`, `linguistic_conflict`, `invalid_entry`), then confirm import (`--confirm`). All imported sets enter Supabase as **`draft`** — never auto-published.
5. **Review & Publish in STUDIO**: Open `/studio` → **Từ vựng** tab → inspect entries, adjust order/metadata, preview the Word List, and click **Xuất bản (Publish)**.
6. **Student Access in HUB**: Open `/` → select matching Certificate level or School grade/semester → click **Vocabulary** to study via **Word List**, **Flashcards**, **Practice**, and **Review**.
