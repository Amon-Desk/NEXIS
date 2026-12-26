#!/usr/bin/env node
/**
 * Deterministically compiles Cambridge A2 Key for Schools 1 (2020) Tests 1-4
 * from `raw images/KET 1(2020) answers.txt` + verified R2 Asset Registry
 * manifests using the canonical `ket-2020` Golden Template and `compileExam`.
 *
 * Usage:
 *   node --import ./tests/register-paths.mjs scripts/compile-ket.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { compileExam } from "../src/lib/pipeline/compiler.ts";
import { buildExamHealthReport } from "../src/lib/pipeline/healthReport.ts";

const ROOT = process.cwd();
const ANSWERS_PATH = path.join(ROOT, "raw images", "KET 1(2020) answers.txt");
const MANIFEST_DIR = path.join(ROOT, "work", "ket", "manifests");
const OUT_DIR = path.join(ROOT, "data", "exams", "ket");
const PUBLIC_ROOT = path.join(ROOT, "public");

const TEST_SPECS = [
  { testNum: 1, id: "ket1-01", title: "KET 1 (2020) - Test 1" },
  { testNum: 2, id: "ket1-02", title: "KET 1 (2020) - Test 2" },
  { testNum: 3, id: "ket1-03", title: "KET 1 (2020) - Test 3" },
  { testNum: 4, id: "ket1-04", title: "KET 1 (2020) - Test 4" },
];

/** Expands accepted answers with phone-space & time-colon variants per KET auto-grading rules. */
function expandAlternatives(rawAlts) {
  const out = new Set();
  for (const item of rawAlts) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    out.add(trimmed);
    // Phone numbers with spaces (e.g. "0776 3214") -> also accept "07763214"
    if (/^\d[\d\s]{5,}$/.test(trimmed) && trimmed.includes(" ")) {
      out.add(trimmed.replace(/\s+/g, ""));
    }
    // Time with dot (e.g. "6.10") -> also accept "6:10"
    if (/^\d{1,2}\.\d{2}$/.test(trimmed)) {
      out.add(trimmed.replace(".", ":"));
    }
  }
  return [...out];
}

/** Parses KET 1(2020) answers.txt into per-test ImportedPartAnswers maps. */
function parseKetAnswerBook(rawText) {
  const byTest = new Map();
  let currentTest = null;
  let currentSection = null;
  let currentPartId = null;

  for (const rawLine of rawText.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^AUTO-GRADING RULES/i.test(line)) break;

    const testMatch = line.match(/^TEST\s+(\d+)$/i);
    if (testMatch) {
      currentTest = Number(testMatch[1]);
      byTest.set(currentTest, {});
      currentSection = null;
      currentPartId = null;
      continue;
    }
    if (!currentTest) continue;

    if (/^READING\s+AND\s+WRITING$/i.test(line)) {
      currentSection = "rw";
      currentPartId = null;
      continue;
    }
    if (/^LISTENING$/i.test(line)) {
      currentSection = "l";
      currentPartId = null;
      continue;
    }

    const partMatch = line.match(/^Part\s+(\d+)(?:\s*:\s*(.*))?$/i);
    if (partMatch && currentSection) {
      const partNum = Number(partMatch[1]);
      currentPartId = `${currentSection}-p${partNum}`;
      const trailing = (partMatch[2] || "").trim();
      const bucket = byTest.get(currentTest);
      if (/manual grading/i.test(trailing)) {
        bucket[currentPartId] = {
          partId: currentPartId,
          items: [["Manual grading — teacher review required"]],
        };
      } else {
        bucket[currentPartId] = { partId: currentPartId, items: [] };
      }
      continue;
    }

    if (!currentPartId) continue;
    // Strip leading question number ("1 B", "25 the", "6 25 June / 25th June")
    const numMatch = line.match(/^\d+\s+(.+)$/);
    const body = numMatch ? numMatch[1].trim() : line;
    const alts = expandAlternatives(body.split(/\s*\/\s*/));
    byTest.get(currentTest)[currentPartId].items.push(alts);
  }

  return byTest;
}

function main() {
  if (!fs.existsSync(ANSWERS_PATH)) {
    throw new Error(`Missing answer key: ${ANSWERS_PATH}`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const rawText = fs.readFileSync(ANSWERS_PATH, "utf8");
  const answersByTest = parseKetAnswerBook(rawText);

  for (const spec of TEST_SPECS) {
    const manifestPath = path.join(MANIFEST_DIR, `${spec.id}.manifest.json`);
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Missing manifest: ${manifestPath}`);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const unverified = manifest.assets.filter((a) => !a.verified);
    if (unverified.length > 0) {
      throw new Error(
        `Refusing to compile ${spec.id}: ${unverified.length} asset(s) not verified on R2.`,
      );
    }

    const answerKey = answersByTest.get(spec.testNum);
    if (!answerKey) {
      throw new Error(`No answers parsed for TEST ${spec.testNum}`);
    }

    const compiled = compileExam({
      id: spec.id,
      level: "ket",
      title: spec.title,
      templateId: "ket-2020",
      durationMin: 90,
      status: "published",
      assets: manifest,
      answerKey,
      content: {
        "rw-p6": {
          prompts: ["Write an email (25 words or more)."],
        },
        "rw-p7": {
          prompts: ["Look at the three pictures. Write the story shown in the pictures (35 words or more)."],
        },
      },
    });

    // Attach imageSize and zoomable from manifest for crisp layout reservation
    const assetByPart = new Map(manifest.assets.map((a) => [a.partId, a]));
    for (const part of compiled.exam.parts) {
      const asset = assetByPart.get(part.id);
      if (asset?.width && asset?.height) {
        part.imageSize = { width: asset.width, height: asset.height };
      }
      part.zoomable = true;
    }

    const health = buildExamHealthReport(compiled.exam, {
      templateId: "ket-2020",
      assetExists: (key) =>
        fs.existsSync(path.join(PUBLIC_ROOT, key.replace(/^\/+/, ""))),
    });

    if (health.blockerCount > 0) {
      console.error(`[ket] ${spec.id} has blockers:`, health.checks);
      process.exit(1);
    }

    const outPath = path.join(OUT_DIR, `${spec.id}.json`);
    fs.writeFileSync(outPath, `${JSON.stringify(compiled.exam, null, 2)}\n`, "utf8");
    console.log(
      `[ket] Compiled ${spec.id} -> ${path.relative(ROOT, outPath)} (blockers=${health.blockerCount}, warnings=${health.warningCount})`,
    );
  }
}

main();
