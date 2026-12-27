#!/usr/bin/env node
/**
 * Deterministically compiles Cambridge Preliminary English Test 6 (PET 6)
 * Tests 1-4 from `work/pet/pet6-answers.txt` + verified R2 Asset Registry
 * manifests using the canonical `pet-classic` Golden Template and `compileExam`.
 *
 * Usage:
 *   node --import ./tests/register-paths.mjs scripts/compile-pet6.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { compileExam } from "../src/lib/pipeline/compiler.ts";
import { buildExamHealthReport } from "../src/lib/pipeline/healthReport.ts";

const ROOT = process.cwd();
const ANSWERS_PATH = path.join(ROOT, "work", "pet", "pet6-answers.txt");
const MANIFEST_DIR = path.join(ROOT, "work", "pet", "manifests");
const OUT_DIR = path.join(ROOT, "data", "exams", "pet");
const PUBLIC_ROOT = path.join(ROOT, "public");

const TEST_SPECS = [
  { testNum: 1, id: "pet6-01", title: "PET 6 - Test 1" },
  { testNum: 2, id: "pet6-02", title: "PET 6 - Test 2" },
  { testNum: 3, id: "pet6-03", title: "PET 6 - Test 3" },
  { testNum: 4, id: "pet6-04", title: "PET 6 - Test 4" },
];

/** Exact starting question number printed in the PET 6 book for each part. */
const PART_START_NUMBER = {
  "r-p1": 1,
  "r-p2": 6,
  "r-p3": 11,
  "r-p4": 21,
  "r-p5": 26,
  "w-p1": 1,
  "w-p2": 6,
  "w-p3": 7,
  "l-p1": 1,
  "l-p2": 8,
  "l-p3": 14,
  "l-p4": 20,
};

/** Parses PET 6 answers.txt into per-test ImportedPartAnswers maps. */
function parsePetAnswerBook(rawText) {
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

    if (/^READING$/i.test(line)) {
      currentSection = "r";
      currentPartId = null;
      continue;
    }
    if (/^WRITING$/i.test(line)) {
      currentSection = "w";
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
    const numMatch = line.match(/^\d+\s+(.+)$/);
    const body = numMatch ? numMatch[1].trim() : line;
    const alts = body
      .split(/\s*\/\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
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
  const answersByTest = parsePetAnswerBook(rawText);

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
      level: "pet",
      title: spec.title,
      templateId: "pet-classic",
      durationMin: 125,
      status: "published",
      assets: manifest,
      answerKey,
      content: {
        "w-p2": {
          prompts: ["Question 6: Write your short message (35–45 words)."],
        },
        "w-p3": {
          prompts: [
            "Question 7 or 8: Write your letter or story (about 100 words).",
          ],
        },
      },
    });

    // Attach imageSize, zoomable, and align printed question numbers with PET 6 book
    const assetByPart = new Map(manifest.assets.map((a) => [a.partId, a]));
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
      templateId: "pet-classic",
      assetExists: (key) =>
        fs.existsSync(path.join(PUBLIC_ROOT, key.replace(/^\/+/, ""))),
    });

    if (health.blockerCount > 0) {
      console.error(`[pet6] ${spec.id} has blockers:`, health.checks);
      process.exit(1);
    }

    const outPath = path.join(OUT_DIR, `${spec.id}.json`);
    fs.writeFileSync(
      outPath,
      `${JSON.stringify(compiled.exam, null, 2)}\n`,
      "utf8",
    );
    console.log(
      `[pet6] Compiled ${spec.id} -> ${path.relative(ROOT, outPath)} (blockers=${health.blockerCount}, warnings=${health.warningCount})`,
    );
  }
}

main();
