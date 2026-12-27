import {
  DEFAULT_YLE_PALETTE,
  getGoldenTemplate,
  resolveTemplateQuestionSpec,
} from "./templates";
import type {
  AnswerKeyImportResult,
  GoldenExamTemplate,
  GoldenPartTemplate,
  ImportedColorAnswer,
  ImportedPartAnswers,
  ImportedPinAnswer,
  TemplateSection,
  ValidationFinding,
} from "./types";

const KNOWN_COLOR_IDS = new Set(DEFAULT_YLE_PALETTE.map((c) => c.id));
const COLOR_SYNONYMS: Record<string, string> = {
  gray: "grey",
  violet: "purple",
};

/**
 * Matches section-only headings like "LISTENING" or "READING & WRITING"
 * as well as combined headings like "LISTENING P2" or "R&W Part 3: 1G, 2E".
 */
const SECTION_ONLY_RE =
  /^(listening|reading\s*(?:&|and)\s*writing|r\s*&\s*w|rw)\s*$/i;
const COMBINED_PART_RE =
  /^(listening|l|reading\s*(?:&|and)\s*writing|r\s*&\s*w|rw)\s*[-:]?\s*(?:part|p)\s*(\d+)\s*(?:[:\-–]\s*(.*))?$/i;
const PART_ONLY_RE = /^(?:part|p)\s*(\d+)\s*(?:[:\-–]\s*(.*))?$/i;
const INLINE_PAIR_RE = /(\d+)\s*[-:.]?\s*([A-Za-z])/g;

function normalizeSection(raw: string): TemplateSection {
  const lower = raw.trim().toLowerCase();
  if (lower.startsWith("l")) return "listening";
  return "reading_writing";
}

function canonicalPartId(section: TemplateSection, partNum: number): string {
  return `${section === "listening" ? "l" : "rw"}-p${partNum}`;
}

/** Splits an answer line into accepted alternatives using `/` or `|`. */
function parseAlternatives(raw: string): string[] {
  // Strip leading numbering like "1. " or "1) " or "1: "
  const cleaned = raw.replace(/^\d+\s*[.):\-]\s*/, "").trim();
  if (!cleaned) return [];
  return cleaned
    .split(/\s*(?:\/|\|)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Parses compact inline answers like "1G, 2E, 3C, 4F, 5H". */
function parseInlineNumberedPairs(inlineText: string): string[][] | null {
  const matches = [...inlineText.matchAll(INLINE_PAIR_RE)];
  if (matches.length === 0) return null;
  // Sort by item number so out-of-order pairs still map cleanly
  const ordered = matches
    .map((m) => ({ num: Number(m[1]), value: m[2].trim() }))
    .sort((a, b) => a.num - b.num);
  return ordered.map((entry) => [entry.value]);
}

function normalizeColorToken(token: string): string | null {
  const lower = token.trim().toLowerCase();
  if (KNOWN_COLOR_IDS.has(lower)) return lower;
  if (COLOR_SYNONYMS[lower]) return COLOR_SYNONYMS[lower];
  return null;
}

function parsePinLines(lines: string[]): ImportedPinAnswer[] {
  return lines
    .map((line) => line.replace(/^\d+\s*[.):\-]\s*/, "").trim())
    .filter(Boolean)
    .map((line) => {
      const sep = line.match(/\s*[-–—:]\s*/);
      if (sep && sep.index !== undefined) {
        const labelText = line.slice(0, sep.index).trim();
        const targetNote = line.slice(sep.index + sep[0].length).trim();
        return { labelText, targetNote: targetNote || undefined };
      }
      return { labelText: line };
    });
}

function parseColorLines(lines: string[]): ImportedColorAnswer[] {
  return lines
    .map((line) => line.replace(/^\d+\s*[.):\-]\s*/, "").trim())
    .filter(Boolean)
    .map((line) => {
      const sep = line.match(/\s*[-–—:]\s*/);
      const head = sep && sep.index !== undefined ? line.slice(0, sep.index).trim() : line;
      const note =
        sep && sep.index !== undefined
          ? line.slice(sep.index + sep[0].length).trim()
          : undefined;

      // Check if the head is a known colour (or colour / colour alternatives)
      const headTokens = head.split(/\s*\/\s*/).map((s) => s.trim()).filter(Boolean);
      const matchedColors = headTokens
        .map(normalizeColorToken)
        .filter((c): c is string => c !== null);

      if (matchedColors.length > 0 && matchedColors.length === headTokens.length) {
        return {
          kind: "color",
          acceptedColors: matchedColors,
          note: note || undefined,
        };
      }

      // Otherwise treat as a write/text target (e.g. "SILVER - box", "ALIENS - robot's tablet")
      return {
        kind: "text",
        acceptedTexts: headTokens,
        note: note || undefined,
      };
    });
}

function normalizeTrueFalse(raw: string): "true" | "false" | null {
  const lower = raw.trim().toLowerCase();
  if (["true", "yes", "y", "tick", "t", "✓", "v"].includes(lower)) return "true";
  if (["false", "no", "n", "cross", "f", "x", "✗"].includes(lower)) return "false";
  return null;
}

function validateAndConvertPart(
  partTemplate: GoldenPartTemplate,
  rawLines: string[],
  findings: ValidationFinding[],
): ImportedPartAnswers {
  const partId = partTemplate.id;

  if (partTemplate.questionType === "image_pin_matching") {
    const pins = parsePinLines(rawLines);
    if (pins.length !== partTemplate.scorableItems) {
      findings.push({
        code: "IMPORT_COUNT_MISMATCH",
        severity: "BLOCKER",
        path: partId,
        message: `${partId}: expected ${partTemplate.scorableItems} pin answers, parsed ${pins.length}.`,
      });
    }
    return { partId, pins };
  }

  if (partTemplate.questionType === "image_color_drop") {
    const colorZones = parseColorLines(rawLines);
    if (colorZones.length !== partTemplate.scorableItems) {
      findings.push({
        code: "IMPORT_COUNT_MISMATCH",
        severity: "BLOCKER",
        path: partId,
        message: `${partId}: expected ${partTemplate.scorableItems} colour/write answers, parsed ${colorZones.length}.`,
      });
    }
    return { partId, colorZones };
  }

  // Simple per-question answers (mcq, fill_blank, true_false)
  const items: string[][] = [];
  for (const line of rawLines) {
    const inlinePairs = parseInlineNumberedPairs(line);
    if (inlinePairs && rawLines.length === 1) {
      items.push(...inlinePairs);
    } else {
      const alts = parseAlternatives(line);
      if (alts.length > 0) items.push(alts);
    }
  }

  if (items.length !== partTemplate.questionCount) {
    const sev =
      partTemplate.scoring === "open_ended" && items.length === 0
        ? "INFO"
        : "BLOCKER";
    findings.push({
      code: "IMPORT_COUNT_MISMATCH",
      severity: sev,
      path: partId,
      message: `${partId}: expected ${partTemplate.questionCount} answer(s), parsed ${items.length}.`,
    });
  }

  // Validate per-question types (supporting mixed question types within one part)
  items.forEach((alts, idx) => {
    const spec = resolveTemplateQuestionSpec(partTemplate, idx + 1);
    if (spec.questionType === "mcq") {
      const rawPrimary = alts[0]?.trim() ?? "";
      if (spec.acceptTextAnswer) {
        if (!rawPrimary) {
          findings.push({
            code: "IMPORT_INVALID_MCQ_OPTION",
            severity: "BLOCKER",
            path: `${partId}-q${idx + 1}`,
            message: `${partId} Q${idx + 1}: MCQ answer is empty.`,
          });
        }
        return;
      }
      const maxCount = spec.mcqOptionCount ?? 3;
      const validLetters = new Set(
        Array.from({ length: maxCount }, (_, i) =>
          String.fromCharCode(97 + i),
        ),
      );
      const primary = rawPrimary.toLowerCase();
      if (!validLetters.has(primary)) {
        findings.push({
          code: "IMPORT_INVALID_MCQ_OPTION",
          severity: "BLOCKER",
          path: `${partId}-q${idx + 1}`,
          message: `${partId} Q${idx + 1}: option "${alts[0]}" is outside A-${String.fromCharCode(64 + maxCount)}.`,
        });
      }
      alts[0] = primary;
    } else if (spec.questionType === "true_false") {
      const normalized = normalizeTrueFalse(alts[0] ?? "");
      if (!normalized) {
        findings.push({
          code: "IMPORT_INVALID_TF_VALUE",
          severity: "BLOCKER",
          path: `${partId}-q${idx + 1}`,
          message: `${partId} Q${idx + 1}: "${alts[0]}" could not be parsed as true/false (yes/no/tick/cross).`,
        });
      } else {
        alts[0] = normalized;
      }
    }
  });

  return { partId, items };
}

/**
 * Parses plain-text answer data grouped by section and Part against a
 * Golden Template. Supports both short headings ("LISTENING P2") and Cambridge
 * answer key sheets ("LISTENING" + "Part 3: 1G, 2E, ...").
 */
export function parsePlainTextAnswerKey(
  rawText: string,
  templateId: string,
): AnswerKeyImportResult {
  const findings: ValidationFinding[] = [];
  const template: GoldenExamTemplate | undefined = getGoldenTemplate(templateId);

  if (!template) {
    return {
      templateId,
      parts: {},
      findings: [
        {
          code: "TEMPLATE_UNKNOWN",
          severity: "BLOCKER",
          path: "templateId",
          message: `Unknown template "${templateId}".`,
        },
      ],
    };
  }

  const templatePartById = new Map(template.parts.map((p) => [p.id, p]));
  const rawBuckets = new Map<string, string[]>();

  let currentSection: TemplateSection | null = null;
  let currentPartId: string | null = null;

  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Ignore decorative title / test divider lines
    if (/^(?:test\s+\d+|cambridge|starters|movers|flyers)/i.test(line)) {
      continue;
    }

    const combinedMatch = line.match(COMBINED_PART_RE);
    if (combinedMatch) {
      currentSection = normalizeSection(combinedMatch[1]);
      const partNum = Number(combinedMatch[2]);
      currentPartId = canonicalPartId(currentSection, partNum);
      if (!rawBuckets.has(currentPartId)) rawBuckets.set(currentPartId, []);
      const trailing = combinedMatch[3]?.trim();
      if (trailing) rawBuckets.get(currentPartId)!.push(trailing);
      continue;
    }

    const sectionMatch = line.match(SECTION_ONLY_RE);
    // Avoid mistaking a lowercase answer word like "listening" inside an active
    // part (e.g. Movers rw-p3 Q5) for a top-level section heading.
    if (
      sectionMatch &&
      (currentPartId === null || /^[A-Z]/.test(line) || /\s|&/.test(line))
    ) {
      currentSection = normalizeSection(sectionMatch[1]);
      currentPartId = null;
      continue;
    }

    const partOnlyMatch = line.match(PART_ONLY_RE);
    if (partOnlyMatch) {
      if (!currentSection) {
        findings.push({
          code: "IMPORT_AMBIGUOUS_PART",
          severity: "WARNING",
          path: line,
          message: `Found "${line}" before any LISTENING or READING & WRITING header.`,
        });
        continue;
      }
      const partNum = Number(partOnlyMatch[1]);
      currentPartId = canonicalPartId(currentSection, partNum);
      if (!rawBuckets.has(currentPartId)) rawBuckets.set(currentPartId, []);
      const trailing = partOnlyMatch[2]?.trim();
      if (trailing) rawBuckets.get(currentPartId)!.push(trailing);
      continue;
    }

    if (!currentPartId) {
      // Unattached prose before the first section heading (e.g. notes) -> ignore
      continue;
    }

    rawBuckets.get(currentPartId)!.push(line);
  }

  const parts: Record<string, ImportedPartAnswers> = {};
  for (const [partId, bucketLines] of rawBuckets.entries()) {
    const partTemplate = templatePartById.get(partId);
    if (!partTemplate) {
      findings.push({
        code: "IMPORT_UNKNOWN_PART",
        severity: "WARNING",
        path: partId,
        message: `Part "${partId}" does not exist in template "${template.id}" and was skipped.`,
      });
      continue;
    }
    parts[partId] = validateAndConvertPart(partTemplate, bucketLines, findings);
  }

  // Flag template parts that were missing from the imported text (as WARNING so partial imports work!)
  for (const partTemplate of template.parts) {
    if (!parts[partTemplate.id] && partTemplate.scoring !== "open_ended") {
      findings.push({
        code: "IMPORT_PART_MISSING",
        severity: "WARNING",
        path: partTemplate.id,
        message: `No answers were provided for "${partTemplate.id}" (${partTemplate.title}).`,
      });
    }
  }

  return { templateId: template.id, parts, findings };
}
