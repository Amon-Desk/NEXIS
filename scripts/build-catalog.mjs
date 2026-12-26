#!/usr/bin/env node
/**
 * Regenerates data/catalog/<level>.json from data/exams/<level>/*.json.
 * Usage: node scripts/build-catalog.mjs
 *
 * questionCount and hasAudio are derived from each exam; `tags` are carried
 * over from the existing catalog entry with the same id (ExamData has no tags).
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkExamCrops } from "./crop-checks.mjs";

const ROOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const EXAMS_DIR = path.join(ROOT_DIR, "data", "exams");
const CATALOG_DIR = path.join(ROOT_DIR, "data", "catalog");

function readJsonFile(filePath) {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new Error(
      `Failed to read JSON at ${path.relative(ROOT_DIR, filePath)}: ${error.message}`,
    );
  }
}

function validateExam(exam, filePath) {
  const label = path.relative(ROOT_DIR, filePath);
  if (!exam || typeof exam !== "object" || Array.isArray(exam)) {
    throw new Error(`${label}: exam must be a JSON object`);
  }
  for (const field of ["id", "level", "title", "durationMin"]) {
    if (exam[field] === undefined || exam[field] === null || exam[field] === "") {
      throw new Error(`${label}: missing required field "${field}"`);
    }
  }
  if (!Array.isArray(exam.parts)) {
    throw new Error(`${label}: "parts" must be an array`);
  }
}

/** Image questions score one point per item; others use `points` (default 1). */
function questionPoints(question) {
  if (question?.type === "image_pin_matching") {
    const labels = Array.isArray(question.labels) ? question.labels : [];
    const answers =
      question.answers && typeof question.answers === "object"
        ? question.answers
        : {};
    return labels.filter(
      (label) =>
        !label?.isExample &&
        Object.prototype.hasOwnProperty.call(answers, label?.id),
    ).length;
  }
  if (question?.type === "image_color_drop") {
    const zones = Array.isArray(question.zones) ? question.zones : [];
    return zones.filter((zone) => !zone?.isExample && !zone?.isDistractor).length;
  }
  return typeof question?.points === "number" ? question.points : 1;
}

function countQuestions(part) {
  if (!Array.isArray(part?.questions)) return 0;
  return part.questions.reduce(
    (sum, question) => sum + questionPoints(question),
    0,
  );
}

function buildCatalogItem(exam, existing) {
  const parts = exam.parts;
  const questionCount = parts.reduce(
    (sum, part) =>
      sum + countQuestions(part),
    0,
  );
  const hasAudio =
    Boolean(exam.audioPath) || parts.some((part) => Boolean(part?.audioPath));

  const item = {
    id: exam.id,
    level: exam.level,
    title: exam.title,
    durationMin: exam.durationMin,
    questionCount,
    hasAudio,
  };

  if (exam.category) item.category = exam.category;
  if (typeof exam.grade === "number") item.grade = exam.grade;
  if (typeof exam.semester === "number") item.semester = exam.semester;

  if (Array.isArray(existing?.tags) && existing.tags.length > 0) {
    item.tags = existing.tags;
  }

  return item;
}

function buildLevelCatalog(level) {
  const levelDir = path.join(EXAMS_DIR, level);
  const catalogPath = path.join(CATALOG_DIR, `${level}.json`);
  const existingCatalog = existsSync(catalogPath)
    ? readJsonFile(catalogPath)
    : [];
  const existingItems = Array.isArray(existingCatalog) ? existingCatalog : [];
  const existingById = new Map(existingItems.map((item) => [item.id, item]));

  const examFiles = readdirSync(levelDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort();

  const items = examFiles
    .map((fileName) => {
      const filePath = path.join(levelDir, fileName);
      const exam = readJsonFile(filePath);
      validateExam(exam, filePath);
      const label = path.relative(ROOT_DIR, filePath);
      for (const warning of checkExamCrops(exam, label)) {
        console.warn(`[catalog] WARNING ${warning}`);
      }
      if (exam.level !== level) {
        throw new Error(
          `${path.relative(ROOT_DIR, filePath)}: level "${exam.level}" does not match folder "${level}"`,
        );
      }
      return buildCatalogItem(exam, existingById.get(exam.id));
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const duplicateIds = items
    .filter((item, index) => index > 0 && item.id === items[index - 1].id)
    .map((item) => item.id);
  if (duplicateIds.length > 0) {
    throw new Error(
      `Duplicate exam id(s) in ${level}: ${duplicateIds.join(", ")}`,
    );
  }

  writeFileSync(catalogPath, `${JSON.stringify(items, null, 2)}\n`, "utf8");
  console.log(
    `[catalog] ${level}: ${items.length} item(s) -> ${path.relative(ROOT_DIR, catalogPath)}`,
  );
}

function main() {
  if (!existsSync(EXAMS_DIR)) {
    console.error(
      `No exams directory found at ${path.relative(ROOT_DIR, EXAMS_DIR)}`,
    );
    process.exit(1);
  }

  mkdirSync(CATALOG_DIR, { recursive: true });

  const levels = readdirSync(EXAMS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  if (levels.length === 0) {
    console.log("[catalog] No exam levels found; nothing to do.");
    return;
  }

  for (const level of levels) {
    buildLevelCatalog(level);
  }
}

main();
