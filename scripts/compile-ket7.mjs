#!/usr/bin/env node
/**
 * Deterministically compiles Cambridge Key English Test 7 (KET 7, Classic)
 * Tests 1-4 from `work/ket7/ket7-answers.txt` + verified R2 Asset Registry
 * manifests using the canonical `ket-classic` Golden Template and `compileExam`.
 *
 * Usage:
 *   node --import ./tests/register-paths.mjs scripts/compile-ket7.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { compileExam } from "../src/lib/pipeline/compiler.ts";
import { buildExamHealthReport } from "../src/lib/pipeline/healthReport.ts";

const ROOT = process.cwd();
const ANSWERS_PATH = path.join(ROOT, "work", "ket7", "ket7-answers.txt");
const MANIFEST_DIR = path.join(ROOT, "work", "ket7", "manifests");
const OUT_DIR = path.join(ROOT, "data", "exams", "ket");
const PUBLIC_ROOT = path.join(ROOT, "public");

const TEST_SPECS = [
  { testNum: 1, id: "ket7-01", title: "KET 7 - Test 1" },
  { testNum: 2, id: "ket7-02", title: "KET 7 - Test 2" },
  { testNum: 3, id: "ket7-03", title: "KET 7 - Test 3" },
  { testNum: 4, id: "ket7-04", title: "KET 7 - Test 4" },
];

/** Exact starting question number printed in the KET 7 book for each part. */
const PART_START_NUMBER = {
  "rw-p1": 1,
  "rw-p2": 6,
  "rw-p3": 11,
  "rw-p4": 21,
  "rw-p5": 28,
  "rw-p6": 36,
  "rw-p7": 41,
  "rw-p8": 51,
  "rw-p9": 56,
  "l-p1": 1,
  "l-p2": 6,
  "l-p3": 11,
  "l-p4": 16,
  "l-p5": 21,
};

/** Expands accepted answers with phone-space & time-colon variants per KET auto-grading rules. */
function expandAlternatives(rawAlts) {
  const out = new Set();
  for (const item of rawAlts) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    out.add(trimmed);
    if (/^\d[\d\s]{5,}$/.test(trimmed) && trimmed.includes(" ")) {
      out.add(trimmed.replace(/\s+/g, ""));
    }
    if (/^\d{1,2}\.\d{2}$/.test(trimmed)) {
      out.add(trimmed.replace(".", ":"));
    }
  }
  return [...out];
}

/** Parses KET 7 answers.txt into per-test ImportedPartAnswers maps. */
function parseKetAnswerBook(rawText) {
  const byTest = new Map();
  let currentTest = null;
  let currentSection = null;
  let currentPartId = null;

  for (const rawLine of rawText.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;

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
          items: [],
        };
      } else {
        bucket[currentPartId] = { partId: currentPartId, items: [] };
      }
      continue;
    }

    if (!currentPartId) continue;
    const numMatch = line.match(/^\d+\s+(.+)$/);
    const body = numMatch ? numMatch[1].trim() : line;
    if (/^Manual grading/i.test(body)) {
      byTest.get(currentTest)[currentPartId].items.push([body]);
    } else {
      const alts = expandAlternatives(body.split(/\s*\/\s*/));
      byTest.get(currentTest)[currentPartId].items.push(alts);
    }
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
      templateId: "ket-classic",
      durationMin: 100,
      status: "published",
      assets: manifest,
      answerKey,
      content: {
        "rw-p9": {
          prompts: ["Question 56: Write a short note or email (25–35 words)."],
        },
      },
    });

    // Attach imageSize, zoomable, and align printed question numbers with KET 7 book
    const audioAsset = manifest.assets.find((a) => a.role === "audio");
    if (audioAsset?.objectKey) {
      compiled.exam.audioPath = audioAsset.objectKey;
    }
    const assetByPart = new Map(
      manifest.assets.filter((a) => a.partId).map((a) => [a.partId, a]),
    );
    for (const part of compiled.exam.parts) {
      const asset = assetByPart.get(part.id);
      if (asset?.width && asset?.height) {
        part.imageSize = { width: asset.width, height: asset.height };
      }
      part.zoomable = true;

      const startNum = PART_START_NUMBER[part.id];
      if (typeof startNum === "number") {
        part.questions.forEach((q, idx) => {
          const bookNum = startNum + idx;
          q.number = bookNum;
          if (/^Question \d+$/.test(q.prompt)) {
            q.prompt = `Question ${bookNum}`;
          }
        });
      }
    }

    const health = buildExamHealthReport(compiled.exam, {
      templateId: "ket-classic",
      assetExists: (key) =>
        fs.existsSync(path.join(PUBLIC_ROOT, key.replace(/^\/+/, ""))),
    });

    if (health.blockerCount > 0) {
      console.error(`[ket7] ${spec.id} has blockers:`, health.checks);
      process.exit(1);
    }

    const outPath = path.join(OUT_DIR, `${spec.id}.json`);
    fs.writeFileSync(
      outPath,
      `${JSON.stringify(compiled.exam, null, 2)}\n`,
      "utf8",
    );
    console.log(
      `[ket7] Compiled ${spec.id} -> ${path.relative(ROOT, outPath)} (blockers=${health.blockerCount}, warnings=${health.warningCount})`,
    );
  }
}

main();
