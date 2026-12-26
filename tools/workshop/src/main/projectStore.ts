import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { redactSensitiveText } from "../shared/redact.ts";
import type {
  ArtifactPreview,
  BookAdapterId,
  ConsoleLogEntry,
  CreateProjectInput,
  ExamCategory,
  FileBucket,
  PipelineStageState,
  ProjectFileEntry,
  ProjectKind,
  ProjectLevel,
  ProjectManifest,
} from "../shared/types.ts";
import {
  assertExistingFile,
  assertSafeId,
  assertWithinDirectory,
  sanitizeFileName,
} from "./security.ts";

const PROJECT_SUBDIRS = [
  "sources/pdfs",
  "sources/audio",
  "sources/keys",
  "sources/manifests",
  "sources/vocab",
  "extracted",
  "media",
  "ai-packs",
  "authored",
  "reports",
  "logs",
] as const;

const BUCKET_TO_DIR: Record<FileBucket, string> = {
  pdfs: "sources/pdfs",
  audio: "sources/audio",
  keys: "sources/keys",
  manifests: "sources/manifests",
  vocabSources: "sources/vocab",
  extracted: "extracted",
  media: "media",
  aiPacks: "ai-packs",
  authored: "authored",
};

const MAX_CONSOLE_HISTORY = 400;

function slugifyProjectId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "project"}-${suffix}`;
}

export function buildInitialStages(
  category: ExamCategory,
  level: ProjectLevel,
  bookAdapter: BookAdapterId,
  projectKind: ProjectKind = "exam",
): PipelineStageState[] {
  if (projectKind === "vocabulary") {
    return [
      {
        id: "vocab_intake",
        label: "Vocabulary Spreadsheet / JSON Intake",
        description:
          "Attach CSV, XLSX, or JSON vocabulary list files. Only word and meaning_vi columns are required; all other fields are optional.",
        status: "ready",
        artifactPaths: [],
      },
      {
        id: "vocab_dry_run",
        label: "Dry-Run Validation & Duplicate Preview",
        description:
          "Detect format, normalize Unicode, validate rows, detect duplicates/conflicts against the Vocabulary Bank, and generate a preview report (zero DB writes).",
        status: "waiting",
        artifactPaths: [],
      },
      {
        id: "vocab_draft_import",
        label: "Confirm Draft Ingestion",
        description:
          "Ingest validated entries and draft set(s) into Supabase Vocabulary Bank via scripts/import-vocab.ts --confirm. Review and publish later in Teacher STUDIO.",
        status: "waiting",
        requiresConfirmation: true,
        confirmationWarning:
          "This creates draft vocabulary set(s) and non-conflicting entries in Supabase. Imported sets remain unpublished (draft) until approved in STUDIO.",
        artifactPaths: [],
      },
    ];
  }

  if (category === "school") {
    return [
      {
        id: "source_intake",
        label: "Authored JSON / ZIP Intake",
        description:
          "Drop individual ExamData JSON files, ZIP packages, and optional companion .meta.json files, or export an AI Pack first.",
        status: "ready",
        artifactPaths: [],
      },
      {
        id: "dry_run_validate",
        label: "Dry-Run Validation & Preview",
        description:
          "Validate ExamData contract, answer integrity, duplicate IDs, taxonomy tags, and run repo import:exams --dry-run (writes nothing).",
        status: "waiting",
        artifactPaths: [],
      },
      {
        id: "draft_import",
        label: "Draft Import",
        description:
          "Import validated examinations as draft into data/exams/school/ via import:exams and rebuild catalog.",
        status: "waiting",
        requiresConfirmation: true,
        confirmationWarning:
          "This writes validated ExamData files into data/exams/ as status: \"draft\" and rebuilds data/catalog/. Existing exams are preserved unless overwrite is explicitly enabled.",
        artifactPaths: [],
      },
      {
        id: "catalog_validate",
        label: "Catalog Rebuild & Preflight",
        description:
          "Run build:catalog and validate:exams across the NEXIS examination library.",
        status: "waiting",
        artifactPaths: [],
      },
      {
        id: "question_bank_sync",
        label: "Question Bank Audit & Sync",
        description:
          "Audit Question Bank classification coverage and synchronize metadata to Supabase without overwriting verified records.",
        status: "waiting",
        requiresConfirmation: true,
        confirmationWarning:
          "This synchronizes Controlled Taxonomy, Blueprints, and Question Bank metadata to Supabase PostgreSQL.",
        artifactPaths: [],
      },
    ];
  }

  const isKnownBookAdapter =
    bookAdapter === "movers_1" ||
    bookAdapter === "flyers_1" ||
    bookAdapter === "ket_1_2020" ||
    bookAdapter === "ielts_19";

  const isYle = level === "starters" || level === "movers" || level === "flyers";

  return [
    {
      id: "source_intake",
      label: "Source Material Intake",
      description:
        "Attach source PDFs, listening audio, answer keys, or verified media manifests without touching NEXIS repository directories.",
      status: "ready",
      artifactPaths: [],
    },
    {
      id: "pdf_prep_extract",
      label: "PDF Prep & Text-First Extraction",
      description: isKnownBookAdapter
        ? `Adapter "${bookAdapter}" selected. Optionally inspect attached PDFs with text-first extraction or proceed to series media export.`
        : isYle
          ? "Scan source PDF via scripts/pdf_prep.py scan to generate contact sheets and plan.json, prioritizing native text over scanned pages."
          : "Analyze source PDF via read-only text-first extractor (PyMuPDF), separating native text from essential visual/scan pages.",
      status: "waiting",
      manualNote: isKnownBookAdapter
        ? undefined
        : "Review extracted text and flagged scan pages before AI authoring or media export.",
      artifactPaths: [],
    },
    {
      id: "export_media",
      label: "Essential Media & Manifest Export",
      description: isKnownBookAdapter
        ? `Run existing series exporter for ${bookAdapter} to generate clean reference pages, audio assets, and R2 Asset Registry manifests.`
        : isYle
          ? "Run scripts/pdf_prep.py run using the reviewed plan.json to export R2 media, text.txt, and ai-pack extracts."
          : "Prepare essential visual assets and media manifest from text-first extraction output.",
      status: "waiting",
      artifactPaths: [],
    },
    {
      id: "ai_authoring",
      label: "AI Pack & Authored ExamData",
      description: isKnownBookAdapter
        ? "Optional for deterministic series adapters. Export an AI Pack or import externally authored ExamData JSON if overriding or extending content."
        : "Unknown/custom book format requires external AI authoring. Use EXPORT AI PACK, generate ExamData JSON externally, then use IMPORT AUTHORED JSON.",
      status: isKnownBookAdapter ? "waiting" : "waiting",
      manualNote: isKnownBookAdapter
        ? "Deterministic compiler adapter is available for this series once R2 manifests are verified."
        : "External AI authoring & manual review required: Workshop does not fabricate examination content.",
      artifactPaths: [],
    },
    {
      id: "r2_upload_verify",
      label: "R2 Upload & Verification",
      description:
        "Upload manifest-declared media assets to Cloudflare R2 via scripts/upload-r2.mjs and verify HTTP 200 reachability before compilation.",
      status: "waiting",
      requiresConfirmation: true,
      confirmationWarning:
        "This uploads media assets to Cloudflare R2 (via Wrangler --remote) and updates verified: true in manifest files.",
      artifactPaths: [],
    },
    {
      id: "compile_or_import",
      label: isKnownBookAdapter
        ? "Deterministic Compile / Draft Import"
        : "Dry-Run & Draft Import",
      description: isKnownBookAdapter
        ? `Run series compilation / verified manifest application for ${bookAdapter}, or import validated authored JSON as draft.`
        : "Validate externally authored ExamData JSON (dry-run first) and import as status: \"draft\" via import:exams.",
      status: "waiting",
      requiresConfirmation: true,
      confirmationWarning:
        "This writes compiled or authored ExamData JSON files into data/exams/. Verified R2 manifests are enforced before deterministic compilation.",
      artifactPaths: [],
    },
    {
      id: "validate_and_catalog",
      label: "Catalog Rebuild & Preflight Validation",
      description:
        "Regenerate data/catalog/ via build:catalog and verify schema, answers, counts, and media via validate:exams.",
      status: "waiting",
      artifactPaths: [],
    },
    {
      id: "question_bank_sync",
      label: "Question Bank Audit & Sync",
      description:
        "Run audit:question-bank (including atomic Listening bundle checks) and sync Question Bank metadata to Supabase.",
      status: "waiting",
      requiresConfirmation: true,
      confirmationWarning:
        "This runs audit:question-bank and sync:question-bank against the configured Supabase project.",
      artifactPaths: [],
    },
  ];
}

export class ProjectStore {
  private workspaceDir: string;

  constructor(workspaceDir: string) {
    this.workspaceDir = path.resolve(workspaceDir);
  }

  setWorkspaceDir(workspaceDir: string): void {
    this.workspaceDir = path.resolve(workspaceDir);
  }

  getWorkspaceDir(): string {
    return this.workspaceDir;
  }

  getProjectsRoot(): string {
    return path.join(this.workspaceDir, "projects");
  }

  getProjectDir(projectId: string): string {
    const safeId = assertSafeId(projectId, "projectId");
    return assertWithinDirectory(
      this.getProjectsRoot(),
      path.join(this.getProjectsRoot(), safeId),
    );
  }

  getManifestPath(projectId: string): string {
    return path.join(this.getProjectDir(projectId), "project.json");
  }

  ensureProjectDirectories(projectId: string): string {
    const dir = this.getProjectDir(projectId);
    fs.mkdirSync(dir, { recursive: true });
    for (const sub of PROJECT_SUBDIRS) {
      fs.mkdirSync(path.join(dir, sub), { recursive: true });
    }
    return dir;
  }

  listProjects(): ProjectManifest[] {
    const root = this.getProjectsRoot();
    if (!fs.existsSync(root)) return [];

    const projects: ProjectManifest[] = [];
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const manifestPath = path.join(root, entry.name, "project.json");
      if (!fs.existsSync(manifestPath)) continue;
      try {
        const parsed = JSON.parse(
          fs.readFileSync(manifestPath, "utf8"),
        ) as ProjectManifest;
        if (parsed && parsed.id) {
          if (!parsed.projectKind) parsed.projectKind = "exam";
          if (!parsed.files.vocabSources) parsed.files.vocabSources = [];
          // Recover any stage left in "running" state from an unexpected crash/close
          let recovered = false;
          for (const stage of parsed.stages ?? []) {
            if (stage.status === "running") {
              stage.status = "ready";
              stage.errorMessage = "Interrupted when Workshop closed; ready to resume.";
              recovered = true;
            }
          }
          if (recovered) {
            this.writeManifestAtomic(parsed);
          }
          projects.push(parsed);
        }
      } catch {
        // Ignore corrupt project directories rather than crashing the list
      }
    }

    return projects.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  }

  getProject(projectId: string): ProjectManifest | null {
    const manifestPath = this.getManifestPath(projectId);
    if (!fs.existsSync(manifestPath)) return null;
    try {
      const parsed = JSON.parse(
        fs.readFileSync(manifestPath, "utf8"),
      ) as ProjectManifest;
      if (parsed && !parsed.projectKind) parsed.projectKind = "exam";
      if (parsed && parsed.files && !parsed.files.vocabSources) {
        parsed.files.vocabSources = [];
      }
      return parsed;
    } catch {
      return null;
    }
  }

  writeManifestAtomic(manifest: ProjectManifest): ProjectManifest {
    manifest.updatedAt = new Date().toISOString();
    const manifestPath = this.getManifestPath(manifest.id);
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    const tmp = `${manifestPath}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    fs.renameSync(tmp, manifestPath);
    return manifest;
  }

  createProject(input: CreateProjectInput): ProjectManifest {
    const name = input.name.trim();
    if (!name) throw new Error("Project name is required.");

    const id = slugifyProjectId(name);
    this.ensureProjectDirectories(id);

    const projectKind: ProjectKind = input.projectKind ?? "exam";
    const level: ProjectLevel =
      input.category === "school" ? "school" : input.level;
    const bookAdapter: BookAdapterId =
      input.category === "school"
        ? "external_ai_authoring"
        : input.bookAdapter || "auto_pdf_prep";

    const now = new Date().toISOString();
    const manifest: ProjectManifest = {
      schemaVersion: 1,
      projectKind,
      id,
      name,
      status: "active",
      createdAt: now,
      updatedAt: now,
      category: input.category,
      level,
      qualification: input.qualification.trim() || (input.category === "school" ? "Global Success" : level.toUpperCase()),
      grade: input.category === "school" ? input.grade : undefined,
      semester: input.category === "school" ? input.semester : undefined,
      sourceExamIds: (input.sourceExamIds ?? [])
        .map((s) => s.trim())
        .filter(Boolean),
      bookAdapter,
      r2Bucket: (input.r2Bucket || "nexis-media").trim(),
      notes: (input.notes || "").trim(),
      ...(input.vocabMeta ? { vocabMeta: input.vocabMeta } : {}),
      files: {
        pdfs: [],
        audio: [],
        keys: [],
        manifests: [],
        extracted: [],
        media: [],
        aiPacks: [],
        authored: [],
        vocabSources: [],
      },
      stages: buildInitialStages(input.category, level, bookAdapter, projectKind),
      consoleHistory: [],
    };

    return this.writeManifestAtomic(manifest);
  }

  duplicateProject(sourceProjectId: string): ProjectManifest {
    const src = this.getProject(sourceProjectId);
    if (!src) throw new Error(`Project not found: ${sourceProjectId}`);

    return this.createProject({
      name: `${src.name} (Copy)`,
      category: src.category,
      level: src.level,
      qualification: src.qualification,
      grade: src.grade,
      semester: src.semester,
      sourceExamIds: [...src.sourceExamIds],
      bookAdapter: src.bookAdapter,
      r2Bucket: src.r2Bucket,
      notes: src.notes,
    });
  }

  updateProjectMeta(
    projectId: string,
    patch: Partial<
      Pick<
        ProjectManifest,
        | "name"
        | "status"
        | "qualification"
        | "grade"
        | "semester"
        | "sourceExamIds"
        | "bookAdapter"
        | "r2Bucket"
        | "notes"
      >
    >,
  ): ProjectManifest {
    const project = this.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);

    if (typeof patch.name === "string" && patch.name.trim()) {
      project.name = patch.name.trim();
    }
    if (patch.status) project.status = patch.status;
    if (typeof patch.qualification === "string") {
      project.qualification = patch.qualification.trim();
    }
    if (project.category === "school") {
      if (patch.grade !== undefined) project.grade = patch.grade;
      if (patch.semester !== undefined) project.semester = patch.semester;
    }
    if (Array.isArray(patch.sourceExamIds)) {
      project.sourceExamIds = patch.sourceExamIds
        .map((s) => s.trim())
        .filter(Boolean);
    }
    if (patch.bookAdapter && patch.bookAdapter !== project.bookAdapter) {
      project.bookAdapter = patch.bookAdapter;
      // Rebuild stage descriptions/metadata while preserving completed stages where IDs match
      const fresh = buildInitialStages(
        project.category,
        project.level,
        project.bookAdapter,
      );
      const oldById = new Map(project.stages.map((s) => [s.id, s]));
      project.stages = fresh.map((stage) => {
        const prev = oldById.get(stage.id);
        return prev
          ? {
              ...stage,
              status: prev.status,
              lastRunAt: prev.lastRunAt,
              summary: prev.summary,
              artifactPaths: prev.artifactPaths,
            }
          : stage;
      });
    }
    if (typeof patch.r2Bucket === "string" && patch.r2Bucket.trim()) {
      project.r2Bucket = patch.r2Bucket.trim();
    }
    if (typeof patch.notes === "string") {
      project.notes = patch.notes;
    }

    return this.writeManifestAtomic(project);
  }

  /**
   * Copies user-selected source files into the isolated project workspace.
   * Original source files are never modified or moved.
   */
  addSourceFiles(
    projectId: string,
    bucket: "pdfs" | "audio" | "keys" | "manifests" | "vocabSources",
    sourcePaths: string[],
  ): ProjectManifest {
    const project = this.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);

    const projectDir = this.ensureProjectDirectories(projectId);
    const destSubdir = BUCKET_TO_DIR[bucket];
    const destDir = assertWithinDirectory(
      projectDir,
      path.join(projectDir, destSubdir),
    );

    let addedAny = false;
    for (const rawPath of sourcePaths) {
      const absSrc = assertExistingFile(rawPath);
      const safeName = sanitizeFileName(path.basename(absSrc));
      const destPath = assertWithinDirectory(destDir, path.join(destDir, safeName));
      fs.copyFileSync(absSrc, destPath);
      addedAny = true;
    }

    if (addedAny) {
      this.syncBucketEntries(project, projectDir, bucket);
      this.markIntakeCompletedAndInvalidate(project, bucket);
      return this.writeManifestAtomic(project);
    }
    return project;
  }

  removeProjectFile(
    projectId: string,
    bucket: FileBucket,
    fileId: string,
  ): ProjectManifest {
    const project = this.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    const projectDir = this.getProjectDir(projectId);

    const entry = project.files[bucket].find((f) => f.id === fileId);
    if (entry) {
      const absTarget = assertWithinDirectory(
        projectDir,
        path.join(projectDir, entry.relativePath),
      );
      if (fs.existsSync(absTarget)) {
        fs.unlinkSync(absTarget);
      }
      this.syncBucketEntries(project, projectDir, bucket);
      if (bucket === "vocabSources") {
        this.invalidateDownstreamStages(project, "vocab_dry_run");
      } else if (bucket === "authored" || bucket === "pdfs" || bucket === "keys" || bucket === "manifests") {
        this.invalidateDownstreamStages(project, bucket === "authored" ? "dry_run_validate" : "pdf_prep_extract");
      }
      return this.writeManifestAtomic(project);
    }
    return project;
  }

  syncBucketEntries(
    project: ProjectManifest,
    projectDir: string,
    bucket: FileBucket,
  ): void {
    const subDir = BUCKET_TO_DIR[bucket];
    const fullDir = path.join(projectDir, subDir);
    if (!fs.existsSync(fullDir)) {
      project.files[bucket] = [];
      return;
    }

    const entries: ProjectFileEntry[] = [];
    const walk = (dir: string) => {
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, item.name);
        if (item.isDirectory()) {
          walk(abs);
        } else if (item.isFile()) {
          const stat = fs.statSync(abs);
          const rel = path.relative(projectDir, abs).replace(/\\/g, "/");
          entries.push({
            id: crypto.createHash("sha1").update(rel).digest("hex").slice(0, 12),
            name: item.name,
            relativePath: rel,
            bucket,
            sizeBytes: stat.size,
            addedAt: stat.mtime.toISOString(),
          });
        }
      }
    };
    walk(fullDir);
    entries.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    project.files[bucket] = entries;
  }

  syncAllBuckets(project: ProjectManifest): void {
    const projectDir = this.getProjectDir(project.id);
    const buckets: FileBucket[] = [
      "pdfs",
      "audio",
      "keys",
      "manifests",
      "vocabSources",
      "extracted",
      "media",
      "aiPacks",
      "authored",
    ];
    for (const bucket of buckets) {
      this.syncBucketEntries(project, projectDir, bucket);
    }
  }

  markIntakeCompletedAndInvalidate(
    project: ProjectManifest,
    changedBucket: FileBucket,
  ): void {
    if (project.projectKind === "vocabulary") {
      const intake = project.stages.find((s) => s.id === "vocab_intake");
      if (intake && project.files.vocabSources.length > 0) {
        intake.status = "completed";
        intake.lastRunAt = new Date().toISOString();
        intake.summary = `${project.files.vocabSources.length} vocabulary source file(s) staged.`;
      }
      this.invalidateDownstreamStages(project, "vocab_dry_run");
      return;
    }

    const intake = project.stages.find((s) => s.id === "source_intake");
    const totalSources =
      project.files.pdfs.length +
      project.files.audio.length +
      project.files.keys.length +
      project.files.manifests.length +
      project.files.authored.length;

    if (intake && totalSources > 0) {
      intake.status = "completed";
      intake.lastRunAt = new Date().toISOString();
      intake.summary = `${totalSources} source/authored file(s) staged in isolated project workspace.`;
    }

    if (project.category === "school") {
      this.invalidateDownstreamStages(project, "dry_run_validate");
    } else if (changedBucket === "authored") {
      this.invalidateDownstreamStages(project, "compile_or_import");
    } else if (changedBucket === "manifests") {
      this.invalidateDownstreamStages(project, "r2_upload_verify");
    } else {
      this.invalidateDownstreamStages(project, "pdf_prep_extract");
    }
  }

  /**
   * Invalidates downstream completed stages when upstream input artifacts change,
   * preserving unaffected earlier stages.
   */
  invalidateDownstreamStages(
    project: ProjectManifest,
    fromStageId: string,
  ): void {
    const startIdx = project.stages.findIndex((s) => s.id === fromStageId);
    if (startIdx < 0) return;

    for (let i = startIdx; i < project.stages.length; i++) {
      const stage = project.stages[i];
      if (stage.status === "running") continue;
      if (i === startIdx) {
        stage.status = "ready";
      } else if (stage.status === "completed" || stage.status === "failed") {
        stage.status = "waiting";
      }
      stage.errorMessage = undefined;
    }
  }

  computeBucketFingerprint(projectDir: string, buckets: FileBucket[]): string {
    const h = crypto.createHash("sha256");
    for (const bucket of buckets) {
      const dir = path.join(projectDir, BUCKET_TO_DIR[bucket]);
      if (!fs.existsSync(dir)) continue;
      const files: string[] = [];
      const walk = (d: string) => {
        for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
          const full = path.join(d, entry.name);
          if (entry.isDirectory()) walk(full);
          else if (entry.isFile()) files.push(full);
        }
      };
      walk(dir);
      files.sort();
      for (const file of files) {
        const stat = fs.statSync(file);
        h.update(`${path.relative(projectDir, file)}:${stat.size}:${stat.mtimeMs}\n`);
      }
    }
    return h.digest("hex").slice(0, 16);
  }

  appendConsoleEntry(
    project: ProjectManifest,
    entry: Omit<ConsoleLogEntry, "id" | "timestamp">,
    secretNeedles: readonly string[] = [],
  ): ConsoleLogEntry {
    const safeEntry: ConsoleLogEntry = {
      id: crypto.randomBytes(4).toString("hex"),
      timestamp: new Date().toISOString(),
      level: entry.level,
      operation: entry.operation,
      message: redactSensitiveText(entry.message, secretNeedles),
      artifactPath: entry.artifactPath,
    };

    project.consoleHistory.push(safeEntry);
    if (project.consoleHistory.length > MAX_CONSOLE_HISTORY) {
      project.consoleHistory = project.consoleHistory.slice(-MAX_CONSOLE_HISTORY);
    }

    // Also append to sanitized project log file
    try {
      const logPath = path.join(
        this.getProjectDir(project.id),
        "logs",
        "workshop.log",
      );
      fs.mkdirSync(path.dirname(logPath), { recursive: true });
      fs.appendFileSync(
        logPath,
        `[${safeEntry.timestamp}] [${safeEntry.level.toUpperCase()}] [${safeEntry.operation}] ${safeEntry.message}\n`,
        "utf8",
      );
    } catch {
      // Non-fatal log persistence issue
    }

    return safeEntry;
  }

  clearConsoleHistory(projectId: string): ProjectManifest {
    const project = this.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    project.consoleHistory = [];
    return this.writeManifestAtomic(project);
  }

  readArtifactPreview(
    projectId: string,
    relativePath: string,
  ): ArtifactPreview {
    const projectDir = this.getProjectDir(projectId);
    const fullPath = assertWithinDirectory(
      projectDir,
      path.join(projectDir, relativePath),
    );
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
      throw new Error(`Artifact not found: ${relativePath}`);
    }
    const stat = fs.statSync(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const isJson = ext === ".json";
    const isText =
      isJson ||
      ext === ".txt" ||
      ext === ".md" ||
      ext === ".log" ||
      ext === ".csv";

    if (!isText) {
      return {
        relativePath,
        fullPath,
        kind: "binary",
        sizeBytes: stat.size,
      };
    }

    const MAX_PREVIEW_BYTES = 128 * 1024;
    const raw = fs.readFileSync(fullPath, "utf8");
    const truncated = raw.length > MAX_PREVIEW_BYTES;
    const content = truncated ? raw.slice(0, MAX_PREVIEW_BYTES) : raw;
    return {
      relativePath,
      fullPath,
      kind: isJson ? "json" : "text",
      sizeBytes: stat.size,
      content,
      truncated,
    };
  }
}
