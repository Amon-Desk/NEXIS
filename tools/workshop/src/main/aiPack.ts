import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";
import { getDefaultTemplateForLevel } from "@/lib/pipeline/templates";
import type { GoldenExamTemplate } from "@/lib/pipeline/types";
import type { LevelId } from "@/types/exam";
import type { ProjectManifest } from "../shared/types.ts";
import {
  assertExistingFile,
  assertWithinDirectory,
  resolveSafeZipEntryPath,
  sanitizeFileName,
} from "./security.ts";
import { formatCanonicalTemplateSummary } from "./yleIngestion.ts";

const AUTHORING_KIT_CORE_FILES = [
  "AUTHORING_SPEC.md",
  "GENERATION_PROMPT.md",
  "exam.schema.json",
  "metadata.schema.json",
  "taxonomy.json",
];

const MAX_PDF_EMBED_BYTES = 25 * 1024 * 1024; // 25 MB safety cap for portable ZIP

function buildGenerationInstructions(
  project: ProjectManifest,
  includedEntries: string[],
  omittedLargePdfs: string[],
  canonicalTemplate?: GoldenExamTemplate,
): string {
  const lines = [
    `# NEXIS External AI Authoring Pack — ${project.name}`,
    "",
    `Generated: ${new Date().toISOString()}`,
    `Project ID: ${project.id}`,
    `Category: ${project.category}`,
    `Level: ${project.level}`,
    ...(canonicalTemplate
      ? [`Canonical Template: ${canonicalTemplate.id} (${canonicalTemplate.displayName})`]
      : []),
    `Qualification / Curriculum: ${project.qualification}`,
    ...(project.category === "school"
      ? [
          `Grade: ${project.grade ?? "Unspecified"}`,
          `Semester: ${project.semester ?? "Unspecified"}`,
        ]
      : []),
    `Target Source Exam ID(s): ${project.sourceExamIds.length > 0 ? project.sourceExamIds.join(", ") : "(assign safe IDs matching ^[a-z0-9][a-z0-9_-]*$)"}`,
    "",
    ...(canonicalTemplate
      ? [...formatCanonicalTemplateSummary(canonicalTemplate), ""]
      : []),
    "## Mandatory Text-First Authoring Policy",
    "1. Prioritize structured native text extracted directly from source PDFs (`sources/extracted/text.txt` or `ai-pack/*/text.txt`).",
    "2. Use verified OCR text when direct extraction is unavailable.",
    "3. Combine native text with essential visual assets ONLY where the assessment requires them (charts, diagrams, maps, photos, YLE picture tasks).",
    "4. Retain full-page images only as fallback/reference when native text is unsuitable.",
    "5. Preserve original wording, instructions, question numbering, paragraph structure, atomic Listening audio dependencies, and YLE interactive scenes.",
    "6. Never invent missing examination content. Flag uncertain or incomplete extractions for manual review.",
    "7. Always set `\"status\": \"draft\"` on every generated ExamData JSON file.",
    "8. Use ONLY taxonomy IDs listed verbatim in `authoring-kit/taxonomy.json` inside optional `<exam-id>.meta.json` companion files.",
    "",
    "## Required Outputs",
    "- One or more valid `<exam-id>.json` files conforming to `authoring-kit/exam.schema.json`.",
    "- Optional companion `<exam-id>.meta.json` files conforming to `authoring-kit/metadata.schema.json` with `\"metadataKind\": \"author_suggestion\"`.",
    "- Return the JSON file(s) (or a ZIP containing them) into NEXIS Workshop via **IMPORT AUTHORED JSON**.",
    "",
    "## Included Pack Contents",
    ...includedEntries.map((entry) => `- \`${entry}\``),
  ];

  if (omittedLargePdfs.length > 0) {
    lines.push(
      "",
      "## Source PDF References (Omitted from ZIP due to >25 MB size)",
      ...omittedLargePdfs.map((name) => `- ${name} (attach separately if needed)`),
    );
  }

  if (project.notes.trim()) {
    lines.push("", "## Producer Notes", project.notes.trim());
  }

  return `${lines.join("\n")}\n`;
}

function addDirectoryFilesToZip(
  zip: AdmZip,
  sourceDir: string,
  zipPrefix: string,
  included: string[],
  filter?: (filePath: string, sizeBytes: number) => boolean,
): void {
  if (!fs.existsSync(sourceDir)) return;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        // Never bundle local coordinate grid overlays or private logs
        if (entry.name === "_ai_grid" || entry.name === "logs") continue;
        walk(full);
      } else if (entry.isFile()) {
        const stat = fs.statSync(full);
        if (filter && !filter(full, stat.size)) continue;
        const rel = path.relative(sourceDir, full).replace(/\\/g, "/");
        const zipDir = path.posix.dirname(path.posix.join(zipPrefix, rel));
        zip.addLocalFile(full, zipDir === "." ? "" : zipDir);
        included.push(path.posix.join(zipPrefix, rel));
      }
    }
  };
  walk(sourceDir);
}

/**
 * Generates a portable AI Pack ZIP containing strictly whitelisted authoring kit files,
 * extracted text, answer keys, essential visuals, manifests, and generation instructions.
 * Never includes credentials, .env files, or unrestricted repository contents.
 */
export function buildPortableAiPack(
  project: ProjectManifest,
  projectDir: string,
  repoPath: string,
): { zipPath: string; relativePath: string; includedFiles: string[] } {
  const zip = new AdmZip();
  const included: string[] = [];
  const omittedLargePdfs: string[] = [];

  // 1. Whitelisted NEXIS Authoring Kit files
  const canonicalTemplate =
    project.category === "certificate"
      ? getDefaultTemplateForLevel(project.level as LevelId)
      : undefined;

  if (repoPath) {
    const kitDir = path.join(repoPath, "docs", "nexis-authoring-kit");
    const exampleFile =
      project.category === "school"
        ? "example-school.json"
        : "example-certificate.json";
    for (const fileName of [...AUTHORING_KIT_CORE_FILES, exampleFile]) {
      const full = path.join(kitDir, fileName);
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        zip.addLocalFile(full, "authoring-kit");
        included.push(`authoring-kit/${fileName}`);
      }
    }
  }

  if (canonicalTemplate) {
    const templateEntry = `authoring-kit/template-${canonicalTemplate.id}.json`;
    zip.addFile(
      templateEntry,
      Buffer.from(`${JSON.stringify(canonicalTemplate, null, 2)}\n`, "utf8"),
    );
    included.push(templateEntry);
  }

  // 2. Extracted text, reports, ai-pack extracts, and essential visuals
  addDirectoryFilesToZip(
    zip,
    path.join(projectDir, "extracted"),
    "sources/extracted",
    included,
    (filePath) => {
      const ext = path.extname(filePath).toLowerCase();
      return (
        ext === ".txt" ||
        ext === ".json" ||
        ext === ".jpg" ||
        ext === ".jpeg" ||
        ext === ".png" ||
        ext === ".pdf"
      );
    },
  );

  // 3. Answer keys
  addDirectoryFilesToZip(
    zip,
    path.join(projectDir, "sources", "keys"),
    "sources/keys",
    included,
  );

  // 4. Media manifests
  addDirectoryFilesToZip(
    zip,
    path.join(projectDir, "sources", "manifests"),
    "sources/manifests",
    included,
  );

  // 5. Essential media assets
  addDirectoryFilesToZip(
    zip,
    path.join(projectDir, "media"),
    "sources/media",
    included,
    (filePath, sizeBytes) => {
      const ext = path.extname(filePath).toLowerCase();
      return (
        sizeBytes <= 8 * 1024 * 1024 &&
        (ext === ".jpg" || ext === ".jpeg" || ext === ".png" || ext === ".json")
      );
    },
  );

  // 6. Source PDFs (include directly if reasonably sized; otherwise record reference)
  const pdfDir = path.join(projectDir, "sources", "pdfs");
  if (fs.existsSync(pdfDir)) {
    for (const entry of fs.readdirSync(pdfDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const full = path.join(pdfDir, entry.name);
      const stat = fs.statSync(full);
      if (stat.size <= MAX_PDF_EMBED_BYTES) {
        zip.addLocalFile(full, "sources/pdfs");
        included.push(`sources/pdfs/${entry.name}`);
      } else {
        omittedLargePdfs.push(entry.name);
      }
    }
  }

  // 7. Audio inventory reference (do not bloat AI Pack with huge MP3s; list filenames)
  const audioNames = project.files.audio.map((a) => a.name);
  if (audioNames.length > 0) {
    const audioInventory = JSON.stringify(
      {
        note: "Listening audio files staged locally for R2 upload; preserve atomic Listening dependencies.",
        files: audioNames,
      },
      null,
      2,
    );
    zip.addFile(
      "sources/audio-inventory.json",
      Buffer.from(`${audioInventory}\n`, "utf8"),
    );
    included.push("sources/audio-inventory.json");
  }

  // 8. Customized generation instructions
  const readme = buildGenerationInstructions(
    project,
    included,
    omittedLargePdfs,
    canonicalTemplate,
  );
  zip.addFile("README_INSTRUCTIONS.md", Buffer.from(readme, "utf8"));
  included.unshift("README_INSTRUCTIONS.md");

  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .slice(0, 19);
  const zipFileName = sanitizeFileName(`${project.id}-ai-pack-${stamp}.zip`);
  const packsDir = path.join(projectDir, "ai-packs");
  fs.mkdirSync(packsDir, { recursive: true });
  const zipPath = assertWithinDirectory(packsDir, path.join(packsDir, zipFileName));
  zip.writeZip(zipPath);

  return {
    zipPath,
    relativePath: `ai-packs/${zipFileName}`,
    includedFiles: included,
  };
}

/**
 * Safely imports externally authored ExamData JSON files, companion .meta.json files,
 * or ZIP packages into `<projectDir>/authored/`.
 */
export function importAuthoredSources(
  projectDir: string,
  sourcePaths: string[],
  replaceFileName?: string,
): { importedFiles: string[]; skippedFiles: string[] } {
  const authoredDir = assertWithinDirectory(
    projectDir,
    path.join(projectDir, "authored"),
  );
  fs.mkdirSync(authoredDir, { recursive: true });

  const importedFiles: string[] = [];
  const skippedFiles: string[] = [];

  for (const rawPath of sourcePaths) {
    const absSrc = assertExistingFile(rawPath);
    const ext = path.extname(absSrc).toLowerCase();

    if (ext === ".json") {
      const targetName = replaceFileName
        ? sanitizeFileName(replaceFileName)
        : sanitizeFileName(path.basename(absSrc));
      const dest = assertWithinDirectory(
        authoredDir,
        path.join(authoredDir, targetName),
      );
      fs.copyFileSync(absSrc, dest);
      importedFiles.push(`authored/${targetName}`);
      continue;
    }

    if (ext === ".zip") {
      const zip = new AdmZip(absSrc);
      const entries = zip.getEntries();
      for (const entry of entries) {
        if (entry.isDirectory) continue;
        const normalized = entry.entryName.replace(/\\/g, "/");
        if (
          normalized.startsWith("__MACOSX/") ||
          path.posix.basename(normalized).startsWith(".")
        ) {
          continue;
        }
        // Validate zip-slip before touching disk
        resolveSafeZipEntryPath(authoredDir, normalized);

        if (!normalized.toLowerCase().endsWith(".json")) {
          skippedFiles.push(normalized);
          continue;
        }

        const safeBase = sanitizeFileName(path.posix.basename(normalized));
        const dest = assertWithinDirectory(
          authoredDir,
          path.join(authoredDir, safeBase),
        );
        fs.writeFileSync(dest, entry.getData());
        importedFiles.push(`authored/${safeBase}`);
      }
      continue;
    }

    skippedFiles.push(path.basename(absSrc));
  }

  return { importedFiles, skippedFiles };
}
