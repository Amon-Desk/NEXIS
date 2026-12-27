/**
 * Exam Preflight Validator
 *
 * Verifies every exam JSON under `data/exams/` against the canonical contract:
 *   - Part count & scorable item count per level (Starters=9/45, Movers=11/60, Flyers=12/69)
 *   - Unique question IDs & valid question types
 *   - Valid answer keys & interaction configs (pins, color zones)
 *   - Meaningful question prompts (flags generic "Question N" placeholders)
 *   - Local media asset existence for every imagePath & audioPath
 *
 * Usage:
 *   node scripts/validate-exams.mjs
 */

import fs from "node:fs";
import path from "node:path";

const EXAMS_ROOT = path.join(process.cwd(), "data", "exams");
const PUBLIC_ROOT = path.join(process.cwd(), "public");

const LEVEL_EXPECTATIONS = {
  starters: { parts: 9, items: 45 },
  movers: { parts: 11, items: 60 },
  flyers: { parts: 12, items: 69 },
  ket: { parts: 12, items: 57 },
};

const VALID_TYPES = new Set([
  "mcq",
  "fill_blank",
  "true_false",
  "matching",
  "image_pin_matching",
  "image_color_drop",
]);

const PLACEHOLDER_PROMPT = /^question\s+\d+$/i;

function scorableCount(question) {
  if (question.type === "image_pin_matching") {
    const exampleIds = new Set(
      (question.labels ?? []).filter((l) => l.isExample).map((l) => l.id),
    );
    return Object.keys(question.answers ?? {}).filter((id) => !exampleIds.has(id)).length;
  }
  if (question.type === "image_color_drop") {
    return (question.zones ?? []).filter((z) => !z.isExample && !z.isDistractor).length;
  }
  return 1;
}

function checkAsset(relPath, where, field, errors) {
  if (!relPath || /^https?:\/\//i.test(relPath)) return;
  const clean = relPath.replace(/^\/+/, "");
  const full = path.join(PUBLIC_ROOT, clean);
  if (!fs.existsSync(full)) {
    errors.push(`${where} [${field}]: missing asset "${clean}"`);
  }
}

const MANUAL_GRADING_RE = /manual\s+(?:teacher\s+)?grading|teacher\s+review/i;

function isManualOpenEnded(q, part) {
  if (q.type !== "fill_blank") return false;
  if (
    q.ui?.manualGrading === true ||
    part.ui?.manualGrading === true ||
    q.optionStyle === "long_form_writing" ||
    part.optionStyle === "long_form_writing"
  ) {
    return true;
  }
  return Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.some((a) => MANUAL_GRADING_RE.test(a));
}

function validateYlePartRules(level, part, pWhere, errors) {
  const qs = Array.isArray(part.questions) ? part.questions : [];
  if ((level === "movers" || level === "flyers") && part.id === "rw-p3") {
    if (qs.length === 6) {
      for (let i = 0; i < 5; i++) {
        if (qs[i].type !== "fill_blank") {
          errors.push(`${pWhere} > ${qs[i].id}: YLE rw-p3 Q${i + 1} must be fill_blank`);
        }
      }
      if (qs[5].type !== "mcq" || !Array.isArray(qs[5].options) || qs[5].options.length !== 3) {
        errors.push(`${pWhere} > ${qs[5].id}: YLE rw-p3 Q6 must be 3-option mcq title selection`);
      }
    }
  }
  if (level === "movers" && part.id === "rw-p6" && qs.length === 6) {
    for (const idx of [4, 5]) {
      if (!isManualOpenEnded(qs[idx], part)) {
        errors.push(`${pWhere} > ${qs[idx].id}: Movers rw-p6 Q${idx + 1} is open-ended and must use manualGrading`);
      }
    }
  }
  if (level === "flyers" && part.id === "rw-p7" && qs.length === 1) {
    if (!isManualOpenEnded(qs[0], part) || (qs[0].optionStyle !== "long_form_writing" && part.optionStyle !== "long_form_writing")) {
      errors.push(`${pWhere} > ${qs[0].id}: Flyers rw-p7 Q1 must use manualGrading and optionStyle "long_form_writing"`);
    }
  }
  if ((level === "movers" || level === "flyers") && part.id === "l-p5" && qs[0]?.type === "image_color_drop") {
    const scorable = (qs[0].zones ?? []).filter((z) => !z.isExample && !z.isDistractor);
    const hasColor = scorable.some((z) => z.kind === "color" || z.kind === "both");
    const hasText = scorable.some((z) => z.kind === "text" || z.kind === "both");
    if (!hasColor || !hasText) {
      errors.push(`${pWhere} > ${qs[0].id}: YLE ${level} l-p5 must include both colour and text zones`);
    }
  }
}

function validateExamFile(filePath) {
  const rel = path.relative(EXAMS_ROOT, filePath).replace(/\\/g, "/");
  const errors = [];
  const warnings = [];

  let exam;
  try {
    exam = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    return { rel, errors: [`Invalid JSON: ${err.message}`], warnings, summary: null };
  }

  const expected = LEVEL_EXPECTATIONS[exam.level];
  const parts = Array.isArray(exam.parts) ? exam.parts : [];
  if (expected && parts.length !== expected.parts) {
    errors.push(`${rel} [parts]: expected ${expected.parts} parts for ${exam.level}, got ${parts.length}`);
  }

  if (exam.audioPath) {
    checkAsset(exam.audioPath, rel, "audioPath", errors);
  }

  const seenIds = new Set();
  let totalItems = 0;

  for (const part of parts) {
    const pWhere = `${rel} > ${part.id || "(missing part.id)"}`;
    if (part.imagePath) checkAsset(part.imagePath, pWhere, "part.imagePath", errors);

    const qs = Array.isArray(part.questions) ? part.questions : [];
    if (qs.length === 0) {
      errors.push(`${pWhere} [questions]: part has 0 questions`);
      continue;
    }

    for (const q of qs) {
      const qWhere = `${pWhere} > ${q.id || "(missing q.id)"}`;
      if (!q.id) {
        errors.push(`${qWhere} [id]: missing question id`);
      } else if (seenIds.has(q.id)) {
        errors.push(`${qWhere} [id]: duplicate question id "${q.id}"`);
      } else {
        seenIds.add(q.id);
      }

      if (!VALID_TYPES.has(q.type)) {
        errors.push(`${qWhere} [type]: invalid type "${q.type}"`);
        continue;
      }

      if (!q.prompt || !q.prompt.trim()) {
        errors.push(`${qWhere} [prompt]: empty prompt`);
      } else if (PLACEHOLDER_PROMPT.test(q.prompt.trim())) {
        warnings.push(`${qWhere} [prompt]: generic placeholder "${q.prompt}"`);
      }

      if (q.imagePath) checkAsset(q.imagePath, qWhere, "question.imagePath", errors);

      totalItems += scorableCount(q);

      if (q.type === "mcq") {
        const opts = Array.isArray(q.options) ? q.options : [];
        if (opts.length < 2) errors.push(`${qWhere} [options]: needs at least 2 options`);
        if (!opts.some((o) => o.id === q.answer)) {
          errors.push(`${qWhere} [answer]: "${q.answer}" not found in options`);
        }
        for (const o of opts) {
          if (o.imagePath) checkAsset(o.imagePath, qWhere, `option(${o.id}).imagePath`, errors);
        }
      } else if (q.type === "fill_blank") {
        const isManualWriting =
          q.ui?.manualGrading === true ||
          part.ui?.manualGrading === true ||
          q.optionStyle === "long_form_writing" ||
          part.optionStyle === "long_form_writing";
        const acc = Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers.filter((a) => a && a.trim()) : [];
        if (acc.length === 0 && !isManualWriting) errors.push(`${qWhere} [acceptedAnswers]: empty answer key`);
      } else if (q.type === "true_false") {
        if (q.answer !== "true" && q.answer !== "false") {
          errors.push(`${qWhere} [answer]: expected "true" or "false", got "${q.answer}"`);
        }
      } else if (q.type === "image_pin_matching") {
        if (!q.imagePath && !part.imagePath) errors.push(`${qWhere} [imagePath]: required for image_pin_matching`);
        if (!Array.isArray(q.labels) || q.labels.length === 0) errors.push(`${qWhere} [labels]: empty`);
        if (!Array.isArray(q.targets) || q.targets.length === 0) errors.push(`${qWhere} [targets]: empty`);
        if (!q.answers || Object.keys(q.answers).length === 0) errors.push(`${qWhere} [answers]: empty`);
      } else if (q.type === "image_color_drop") {
        if (!q.imagePath && !part.imagePath) errors.push(`${qWhere} [imagePath]: required for image_color_drop`);
        if (!Array.isArray(q.palette) || q.palette.length === 0) errors.push(`${qWhere} [palette]: empty`);
        if (!Array.isArray(q.zones) || q.zones.length === 0) errors.push(`${qWhere} [zones]: empty`);
      }
    }
    validateYlePartRules(exam.level, part, pWhere, errors);
  }

  if (expected && totalItems !== expected.items) {
    errors.push(`${rel} [totalItems]: expected ${expected.items} scorable items for ${exam.level}, got ${totalItems}`);
  }

  return { rel, errors, warnings, summary: { parts: parts.length, items: totalItems } };
}

function walkJson(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkJson(full));
    else if (entry.name.endsWith(".json")) results.push(full);
  }
  return results.sort();
}

const files = walkJson(EXAMS_ROOT);
let totalErrors = 0;
let totalWarnings = 0;

for (const file of files) {
  const res = validateExamFile(file);
  totalErrors += res.errors.length;
  totalWarnings += res.warnings.length;
  const tag = res.errors.length === 0 ? "PASS" : "FAIL";
  const info = res.summary ? `(${res.summary.parts} parts, ${res.summary.items} items)` : "";
  console.log(`[${tag}] ${res.rel} ${info} — ${res.errors.length} error(s), ${res.warnings.length} warning(s)`);
  for (const e of res.errors) console.log(`   ERROR: ${e}`);
  if (res.warnings.length > 0) {
    console.log(`   WARN:  ${res.warnings.length} placeholder prompt(s) (first: ${res.warnings[0]})`);
  }
}

console.log(`\nSummary: ${files.length} exams checked, ${totalErrors} error(s), ${totalWarnings} warning(s).`);
if (totalErrors > 0) process.exitCode = 1;
