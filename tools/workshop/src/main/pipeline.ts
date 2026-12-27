import { type ChildProcess, execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { redactSensitiveText } from "../shared/redact.ts";
import type {
  ActiveOperationInfo,
  ConsoleLogEntry,
  EnvReadinessReport,
  ProjectManifest,
  RunStageOptions,
  StageRunResult,
} from "../shared/types.ts";
import { collectEnvSecretNeedles, runEnvironmentReadinessCheck } from "./envCheck.ts";
import type { ProjectStore } from "./projectStore.ts";
import { inspectAuthoredExams } from "./validator.ts";
import {
  compileYleDraftsFromAnswerKeys,
  isYleLevel,
  parseYleAnswerKeys,
  validateRepoYleExams,
} from "./yleIngestion.ts";

export interface PipelineEventHandlers {
  onLog: (entry: ConsoleLogEntry & { projectId: string }) => void;
  onProjectUpdated: (project: ProjectManifest) => void;
  onOperationState: (info: ActiveOperationInfo) => void;
}

const BOOK_EXPORTER_MAP: Record<
  string,
  { script: string; level: string; compiler?: string[]; usesManifestApply?: boolean }
> = {
  movers_1: {
    script: "scripts/export-movers-pages.py",
    level: "movers",
    usesManifestApply: true,
  },
  flyers_1: {
    script: "scripts/export-flyers-pages.py",
    level: "flyers",
    usesManifestApply: true,
  },
  ket_1_2020: {
    script: "scripts/export-ket-pages.py",
    level: "ket",
    compiler: ["--import", "./tests/register-paths.mjs", "scripts/compile-ket.mjs"],
  },
  ielts_19: {
    script: "scripts/export-ielts19-pages.py",
    level: "ielts",
    compiler: ["scripts/compile-ielts19.mjs"],
  },
};

function resolvePdfInspectScript(): string {
  // Packaged Electron puts pdfInspect.py under process.resourcesPath/scripts/pdfInspect.py
  if (process.resourcesPath) {
    const packaged = path.join(process.resourcesPath, "scripts", "pdfInspect.py");
    if (fs.existsSync(packaged)) return packaged;
  }
  const devCandidate = path.resolve(
    path.dirname(__filename),
    "../../src/main/pdfInspect.py",
  );
  if (fs.existsSync(devCandidate)) return devCandidate;
  return path.resolve(process.cwd(), "src/main/pdfInspect.py");
}

function findManifestFiles(projectDir: string, repoPath: string, project: ProjectManifest): string[] {
  const dirs = [path.join(projectDir, "sources", "manifests")];
  const bookSpec = BOOK_EXPORTER_MAP[project.bookAdapter];
  if (bookSpec && repoPath) {
    dirs.push(path.join(repoPath, "work", bookSpec.level, "manifests"));
  }
  const found: string[] = [];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".manifest.json")) {
        found.push(path.join(dir, entry.name));
      }
    }
  }
  return found;
}

function checkManifestsVerified(manifestFiles: string[]): {
  totalAssets: number;
  verifiedAssets: number;
  unverifiedAssets: number;
} {
  let totalAssets = 0;
  let verifiedAssets = 0;
  for (const file of manifestFiles) {
    try {
      const m = JSON.parse(fs.readFileSync(file, "utf8")) as {
        assets?: Array<{ verified?: boolean }>;
      };
      for (const a of m.assets ?? []) {
        totalAssets += 1;
        if (a?.verified) verifiedAssets += 1;
      }
    } catch {
      // Ignore unreadable manifest
    }
  }
  return {
    totalAssets,
    verifiedAssets,
    unverifiedAssets: totalAssets - verifiedAssets,
  };
}

export class PipelineRunner {
  private readonly store: ProjectStore;
  private readonly events: PipelineEventHandlers;
  private activeChild: ChildProcess | null = null;
  private cancelled = false;
  private activeOp: ActiveOperationInfo = {
    running: false,
    projectId: null,
    stageId: null,
    label: null,
    startedAt: null,
  };

  constructor(store: ProjectStore, events: PipelineEventHandlers) {
    this.store = store;
    this.events = events;
  }

  getActiveOperation(): ActiveOperationInfo {
    return { ...this.activeOp };
  }

  private setActiveOperation(info: ActiveOperationInfo): void {
    this.activeOp = info;
    this.events.onOperationState({ ...info });
  }

  async cancelActiveOperation(): Promise<{ cancelled: boolean }> {
    if (!this.activeOp.running || !this.activeChild) {
      return { cancelled: false };
    }
    this.cancelled = true;
    const pid = this.activeChild.pid;
    if (pid) {
      if (process.platform === "win32") {
        await new Promise<void>((resolve) => {
          execFile(
            "taskkill",
            ["/PID", String(pid), "/T", "/F"],
            { windowsHide: true },
            () => resolve(),
          );
        });
      } else {
        this.activeChild.kill("SIGTERM");
      }
    }
    return { cancelled: true };
  }

  private emitLog(
    project: ProjectManifest,
    level: ConsoleLogEntry["level"],
    operation: string,
    message: string,
    secretNeedles: readonly string[],
    artifactPath?: string,
  ): void {
    const entry = this.store.appendConsoleEntry(
      project,
      { level, operation, message, artifactPath },
      secretNeedles,
    );
    this.events.onLog({ ...entry, projectId: project.id });
  }

  /**
   * Executes a validated subprocess strictly without shell string concatenation.
   */
  private runProcess(
    executable: string,
    args: string[],
    cwd: string,
    project: ProjectManifest,
    operation: string,
    secretNeedles: readonly string[],
  ): Promise<{ code: number; stdout: string; stderr: string }> {
    return new Promise((resolve, reject) => {
      let stdoutBuf = "";
      let stderrBuf = "";

      const child = spawn(executable, args, {
        cwd,
        shell: false,
        windowsHide: true,
        env: { ...process.env },
      });
      this.activeChild = child;

      const handleChunk = (chunk: Buffer, stream: "stdout" | "error") => {
        const text = chunk.toString("utf8");
        if (stream === "stdout") stdoutBuf += text;
        else stderrBuf += text;

        const lines = text.split(/\r?\n/);
        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (!line) continue;
          const redacted = redactSensitiveText(line, secretNeedles);
          const inferredLevel: ConsoleLogEntry["level"] =
            stream === "error" || /\[FAIL\]|ERROR:/i.test(redacted)
              ? "error"
              : /\[WARN\]|WARNING/i.test(redacted)
                ? "warn"
                : "stdout";
          this.emitLog(project, inferredLevel, operation, redacted, secretNeedles);
        }
      };

      child.stdout?.on("data", (d: Buffer) => handleChunk(d, "stdout"));
      child.stderr?.on("data", (d: Buffer) => handleChunk(d, "error"));

      child.on("error", (err) => {
        this.activeChild = null;
        reject(err);
      });

      child.on("close", (code) => {
        this.activeChild = null;
        resolve({
          code: code ?? (this.cancelled ? 130 : 1),
          stdout: redactSensitiveText(stdoutBuf, secretNeedles),
          stderr: redactSensitiveText(stderrBuf, secretNeedles),
        });
      });
    });
  }

  async runStage(
    projectId: string,
    stageId: string,
    repoPath: string,
    options: RunStageOptions = {},
  ): Promise<StageRunResult> {
    if (this.activeOp.running) {
      const current = this.store.getProject(projectId);
      if (!current) throw new Error(`Project not found: ${projectId}`);
      return {
        ok: false,
        project: current,
        message: `Another pipeline operation is already running (${this.activeOp.label}). Wait or cancel it first.`,
      };
    }

    const project = this.store.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    const stage = project.stages.find((s) => s.id === stageId);
    if (!stage) throw new Error(`Unknown stage "${stageId}"`);

    if (stage.requiresConfirmation && !options.confirmed && !options.dryRunOnly) {
      return {
        ok: false,
        project,
        requiresConfirmation: true,
        message:
          stage.confirmationWarning ||
          "Explicit owner confirmation is required before running this stage.",
      };
    }

    const envReport = await runEnvironmentReadinessCheck(repoPath);
    if (!envReport.repoValid) {
      return {
        ok: false,
        project,
        message: "NEXIS repository is not connected or incomplete. Configure it in Settings first.",
      };
    }

    const secretNeedles = collectEnvSecretNeedles(repoPath);
    const projectDir = this.store.ensureProjectDirectories(project.id);
    const startedMs = Date.now();
    this.cancelled = false;

    stage.status = "running";
    stage.errorMessage = undefined;
    this.store.writeManifestAtomic(project);
    this.events.onProjectUpdated(project);
    this.setActiveOperation({
      running: true,
      projectId: project.id,
      stageId: stage.id,
      label: stage.label,
      startedAt: new Date().toISOString(),
    });

    this.emitLog(
      project,
      "info",
      stage.label,
      `Starting stage "${stage.label}" for project "${project.name}"`,
      secretNeedles,
    );

    try {
      const outcome = await this.executeStageBody(
        project,
        projectDir,
        stage.id,
        repoPath,
        envReport,
        secretNeedles,
        options,
      );

      if (this.cancelled) {
        stage.status = "ready";
        stage.errorMessage = "Operation cancelled by user.";
        this.emitLog(
          project,
          "warn",
          stage.label,
          "Operation cancelled safely.",
          secretNeedles,
        );
      } else {
        stage.status = outcome.status;
        stage.summary = outcome.summary;
        stage.errorMessage = outcome.errorMessage;
        stage.artifactPaths = outcome.artifactPaths;
        stage.lastRunAt = new Date().toISOString();
        stage.durationMs = Date.now() - startedMs;

        // Promote immediate next waiting stage to ready when completed
        if (outcome.status === "completed") {
          const idx = project.stages.findIndex((s) => s.id === stage.id);
          if (idx >= 0 && idx + 1 < project.stages.length) {
            if (project.stages[idx + 1].status === "waiting") {
              project.stages[idx + 1].status = "ready";
            }
          }
          // Check if all stages completed
          if (project.stages.every((s) => s.status === "completed")) {
            project.status = "completed";
          }
          this.emitLog(
            project,
            "success",
            stage.label,
            outcome.summary,
            secretNeedles,
          );
        } else if (outcome.status === "requires_review") {
          this.emitLog(
            project,
            "warn",
            stage.label,
            outcome.summary,
            secretNeedles,
          );
        } else {
          this.emitLog(
            project,
            "error",
            stage.label,
            outcome.errorMessage || outcome.summary,
            secretNeedles,
          );
        }
      }

      this.store.syncAllBuckets(project);
      this.store.writeManifestAtomic(project);
      this.events.onProjectUpdated(project);

      return {
        ok: stage.status === "completed" || stage.status === "requires_review",
        project,
        message: stage.errorMessage || stage.summary || "Stage finished.",
      };
    } catch (err) {
      const msg = redactSensitiveText(
        (err as Error).message || String(err),
        secretNeedles,
      );
      stage.status = "failed";
      stage.errorMessage = msg;
      stage.durationMs = Date.now() - startedMs;
      this.emitLog(project, "error", stage.label, msg, secretNeedles);
      this.store.writeManifestAtomic(project);
      this.events.onProjectUpdated(project);
      return { ok: false, project, message: msg };
    } finally {
      this.setActiveOperation({
        running: false,
        projectId: null,
        stageId: null,
        label: null,
        startedAt: null,
      });
    }
  }

  private async executeStageBody(
    project: ProjectManifest,
    projectDir: string,
    stageId: string,
    repoPath: string,
    env: EnvReadinessReport,
    secretNeedles: readonly string[],
    options: RunStageOptions,
  ): Promise<{
    status: "completed" | "requires_review" | "failed";
    summary: string;
    errorMessage?: string;
    artifactPaths: string[];
  }> {
    const nodeExe = env.nodeExecutable;
    const pyExe = env.pythonExecutable;
    const pyPrefix = env.pythonArgsPrefix;

    const requireNode = (): string => {
      if (!nodeExe) {
        throw new Error(
          "Node.js runtime not found. Install Node.js and verify it in Settings.",
        );
      }
      return nodeExe;
    };

    const requirePython = (): { exe: string; prefix: string[] } => {
      if (!pyExe) {
        throw new Error(
          "Python runtime not found. Install Python 3 + scripts/requirements-pdf.txt and verify in Settings.",
        );
      }
      return { exe: pyExe, prefix: pyPrefix };
    };

    // 0. Vocabulary bulk import stages
    if (stageId === "vocab_intake") {
      this.store.syncAllBuckets(project);
      const count = project.files.vocabSources.length;
      if (count === 0) {
        return {
          status: "failed",
          summary: "No vocabulary list files attached yet.",
          errorMessage:
            "Attach a .csv, .xlsx, or .json vocabulary spreadsheet in Vocabulary Sources first.",
          artifactPaths: [],
        };
      }
      const supported = project.files.vocabSources.filter((f) =>
        /\.(csv|xlsx|json)$/i.test(f.name),
      );
      if (supported.length === 0) {
        return {
          status: "failed",
          summary: "Unsupported vocabulary source format.",
          errorMessage: "Supported formats: .csv, .xlsx, and .json.",
          artifactPaths: [],
        };
      }
      return {
        status: "completed",
        summary: `${supported.length} vocabulary source file(s) staged and ready for dry-run validation.`,
        artifactPaths: supported.map((f) => f.relativePath),
      };
    }

    if (stageId === "vocab_dry_run" || stageId === "vocab_draft_import") {
      const node = requireNode();
      this.store.syncAllBuckets(project);
      const vocabFiles = project.files.vocabSources.filter((f) =>
        /\.(csv|xlsx|json)$/i.test(f.name),
      );
      if (vocabFiles.length === 0) {
        return {
          status: "failed",
          summary: "No vocabulary source files to process.",
          errorMessage: "Attach a .csv, .xlsx, or .json file before running this stage.",
          artifactPaths: [],
        };
      }

      const isConfirm = stageId === "vocab_draft_import" && !options.dryRunOnly;
      const reportsDir = path.join(projectDir, "reports");
      fs.mkdirSync(reportsDir, { recursive: true });
      const artifactPaths: string[] = [];
      let totalValid = 0;
      let totalInvalid = 0;
      let totalConflicts = 0;
      let lastReport: ProjectManifest["vocabReport"] | undefined;

      for (let i = 0; i < vocabFiles.length; i++) {
        const fileEntry = vocabFiles[i];
        const absSource = path.join(projectDir, fileEntry.relativePath);
        const reportFileName =
          vocabFiles.length === 1
            ? "vocab-dry-run.json"
            : `vocab-dry-run-${i + 1}.json`;
        const absReport = path.join(reportsDir, reportFileName);

        const defaultTitle =
          project.vocabMeta?.setTitle?.trim() ||
          path.basename(fileEntry.name, path.extname(fileEntry.name)).replace(/[-_]+/g, " ");
        const cliArgs = [
          "--env-file-if-exists=.env.local",
          "--import",
          "./tests/register-paths.mjs",
          "scripts/import-vocab.ts",
          absSource,
          `--category=${project.category}`,
          `--set-title=${defaultTitle}`,
          `--report-out=${absReport}`,
          isConfirm ? "--confirm" : "--dry-run",
        ];

        if (project.category === "certificate" && project.level !== "school") {
          cliArgs.push(`--level=${project.level}`);
          if (project.vocabMeta?.topic?.trim()) {
            cliArgs.push(`--topic=${project.vocabMeta.topic.trim()}`);
          }
          if (project.vocabMeta?.subtopic?.trim()) {
            cliArgs.push(`--subtopic=${project.vocabMeta.subtopic.trim()}`);
          }
        } else {
          if (project.grade !== undefined) cliArgs.push(`--grade=${project.grade}`);
          if (project.semester !== undefined) cliArgs.push(`--semester=${project.semester}`);
          const curriculum =
            project.vocabMeta?.curriculum?.trim() || project.qualification?.trim();
          if (curriculum) cliArgs.push(`--curriculum=${curriculum}`);
          if (project.vocabMeta?.unit?.trim()) {
            cliArgs.push(`--unit=${project.vocabMeta.unit.trim()}`);
          }
          if (project.vocabMeta?.topic?.trim()) {
            cliArgs.push(`--topic=${project.vocabMeta.topic.trim()}`);
          }
        }
        if (project.vocabMeta?.description?.trim()) {
          cliArgs.push(`--description=${project.vocabMeta.description.trim()}`);
        }

        const res = await this.runProcess(
          node,
          cliArgs,
          repoPath,
          project,
          isConfirm ? "import:vocab --confirm" : "import:vocab --dry-run",
          secretNeedles,
        );

        if (fs.existsSync(absReport)) {
          artifactPaths.push(`reports/${reportFileName}`);
          try {
            const parsed = JSON.parse(
              fs.readFileSync(absReport, "utf8"),
            ) as ProjectManifest["vocabReport"];
            if (parsed) {
              lastReport = parsed;
              totalValid += parsed.validRows ?? 0;
              totalInvalid += parsed.invalidRows ?? 0;
              totalConflicts += parsed.conflictCount ?? 0;
            }
          } catch {
            // Keep running error reporting below
          }
        }

        if (isConfirm && res.code !== 0) {
          if (lastReport) project.vocabReport = lastReport;
          return {
            status: "failed",
            summary: `Draft vocabulary ingestion failed for "${fileEntry.name}".`,
            errorMessage: `scripts/import-vocab.ts exited with code ${res.code}. Check Console logs and Supabase configuration.`,
            artifactPaths,
          };
        }
        if (!isConfirm && res.code !== 0 && !fs.existsSync(absReport)) {
          return {
            status: "failed",
            summary: `Vocabulary dry-run failed for "${fileEntry.name}".`,
            errorMessage: `scripts/import-vocab.ts exited with code ${res.code}.`,
            artifactPaths,
          };
        }
      }

      if (lastReport) {
        project.vocabReport = lastReport;
      }

      if (!isConfirm) {
        if (totalInvalid > 0 || totalConflicts > 0) {
          return {
            status: "requires_review",
            summary: `Dry-run complete: ${totalValid} valid, ${totalInvalid} invalid, ${totalConflicts} conflict(s). Review diagnostics in Validation & Preview before confirming draft import.`,
            artifactPaths,
          };
        }
        return {
          status: "completed",
          summary: `Dry-run passed: ${totalValid} valid row(s), 0 invalid, 0 conflicts. Zero DB writes made; ready for Confirm Draft Ingestion.`,
          artifactPaths,
        };
      }

      return {
        status: "completed",
        summary: `Ingested ${totalValid} valid row(s) as DRAFT into Supabase Vocabulary Bank (${totalConflicts} conflict(s) skipped). Review and publish in Teacher STUDIO.`,
        artifactPaths,
      };
    }

    // 1. Source intake check
    if (stageId === "source_intake") {
      this.store.syncAllBuckets(project);
      const count =
        project.files.pdfs.length +
        project.files.audio.length +
        project.files.keys.length +
        project.files.manifests.length +
        project.files.authored.length;

      const bookSpec = BOOK_EXPORTER_MAP[project.bookAdapter];
      if (count === 0 && !bookSpec) {
        return {
          status: "failed",
          summary: "No source or authored files attached yet.",
          errorMessage:
            "Add PDFs/audio/keys/manifests or import authored ExamData JSON files first.",
          artifactPaths: [],
        };
      }
      return {
        status: "completed",
        summary:
          count > 0
            ? `${count} project file(s) verified in isolated workspace.`
            : `Series adapter "${project.bookAdapter}" uses repository raw images/.`,
        artifactPaths: [],
      };
    }

    // 2. Certificate PDF prep & text-first extraction
    if (stageId === "pdf_prep_extract") {
      const py = requirePython();
      const bookSpec = BOOK_EXPORTER_MAP[project.bookAdapter];
      const extractedDir = path.join(projectDir, "extracted");
      fs.mkdirSync(extractedDir, { recursive: true });

      if (project.files.pdfs.length === 0) {
        if (bookSpec) {
          return {
            status: "completed",
            summary: `Using repo series adapter "${project.bookAdapter}" (no local override PDF uploaded).`,
            artifactPaths: [],
          };
        }
        return {
          status: "failed",
          summary: "No source PDF uploaded.",
          errorMessage: "Attach a source PDF in Source Files before running PDF prep.",
          artifactPaths: [],
        };
      }

      const mainPdf = path.join(projectDir, project.files.pdfs[0].relativePath);
      const keysPdf =
        project.files.keys.length > 0
          ? path.join(projectDir, project.files.keys[0].relativePath)
          : null;
      const audioDir =
        project.files.audio.length > 0
          ? path.join(projectDir, "sources", "audio")
          : null;

      // Always run read-only text-first inspection so we have clear tier counts
      const inspectScript = resolvePdfInspectScript();
      this.emitLog(
        project,
        "info",
        "Text-First Analysis",
        `Inspecting "${path.basename(mainPdf)}" under Mandatory Text-First Policy...`,
        secretNeedles,
      );
      const inspectRes = await this.runProcess(
        py.exe,
        [...py.prefix, inspectScript, "--pdf", mainPdf, "--out", extractedDir],
        repoPath,
        project,
        "Text-First Analysis",
        secretNeedles,
      );

      const reportFile = path.join(extractedDir, "extraction-report.json");
      if (inspectRes.code === 0 && fs.existsSync(reportFile)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(reportFile, "utf8"));
          project.textFirstReport = {
            generatedAt: parsed.generatedAt,
            sourcePdf: parsed.sourcePdf,
            totalPages: parsed.totalPages,
            tier1NativeTextPages: parsed.tier1NativeTextPages,
            tier2OcrRecommendedPages: parsed.tier2OcrRecommendedPages,
            tier3TextPlusVisualPages: parsed.tier3TextPlusVisualPages,
            tier4ScanFallbackPages: parsed.tier4ScanFallbackPages,
            flaggedReviewPages: parsed.flaggedReviewPages ?? [],
            outputTextPath: "extracted/text.txt",
            summary: parsed.summary,
          };
        } catch {
          // Ignore report parse error
        }
      }

      const artifacts: string[] = [];
      if (fs.existsSync(path.join(extractedDir, "text.txt"))) {
        artifacts.push("extracted/text.txt");
      }
      if (fs.existsSync(reportFile)) {
        artifacts.push("extracted/extraction-report.json");
      }

      // For YLE levels (starters/movers/flyers), also run NEXIS scripts/pdf_prep.py scan
      const isYle =
        project.level === "starters" ||
        project.level === "movers" ||
        project.level === "flyers";
      if (isYle && !bookSpec) {
        const scanArgs = [
          ...py.prefix,
          path.join(repoPath, "scripts", "pdf_prep.py"),
          "scan",
          "--level",
          project.level,
          "--pdf",
          mainPdf,
          "--out",
          extractedDir,
        ];
        if (keysPdf && keysPdf.toLowerCase().endsWith(".pdf")) {
          scanArgs.push("--keys", keysPdf);
        }
        if (audioDir) {
          scanArgs.push("--audio-dir", audioDir);
        }
        const scanRes = await this.runProcess(
          py.exe,
          scanArgs,
          repoPath,
          project,
          "pdf_prep.py scan",
          secretNeedles,
        );
        if (scanRes.code !== 0) {
          return {
            status: "failed",
            summary: "pdf_prep.py scan failed.",
            errorMessage: `scripts/pdf_prep.py scan exited with code ${scanRes.code}.`,
            artifactPaths: artifacts,
          };
        }
        if (fs.existsSync(path.join(extractedDir, "plan.json"))) {
          artifacts.push("extracted/plan.json");
        }
        return {
          status: "requires_review",
          summary:
            "Generated plan.json, contact sheets, and text-first report. Review plan.json and flagged pages before exporting media.",
          artifactPaths: artifacts,
        };
      }

      if (inspectRes.code !== 0) {
        return {
          status: "failed",
          summary: "PDF text-first extraction failed.",
          errorMessage: `Text-first PDF inspector exited with code ${inspectRes.code}. Ensure PyMuPDF (pymupdf) is installed.`,
          artifactPaths: artifacts,
        };
      }

      const flagged = project.textFirstReport?.flaggedReviewPages.length ?? 0;
      return {
        status: flagged > 0 ? "requires_review" : "completed",
        summary:
          flagged > 0
            ? `${project.textFirstReport?.summary ?? "Extraction complete."} ${flagged} page(s) flagged for OCR/visual review.`
            : project.textFirstReport?.summary ?? "Native text extraction completed.",
        artifactPaths: artifacts,
      };
    }

    // 3. Certificate essential media & manifest export
    if (stageId === "export_media") {
      const py = requirePython();
      const bookSpec = BOOK_EXPORTER_MAP[project.bookAdapter];

      if (bookSpec) {
        const scriptPath = path.join(repoPath, bookSpec.script);
        if (!fs.existsSync(scriptPath)) {
          throw new Error(`Missing repository exporter script: ${bookSpec.script}`);
        }
        const res = await this.runProcess(
          py.exe,
          [...py.prefix, scriptPath],
          repoPath,
          project,
          bookSpec.script,
          secretNeedles,
        );
        if (res.code !== 0) {
          return {
            status: "failed",
            summary: `Series exporter ${bookSpec.script} failed.`,
            errorMessage: `Exporter exited with code ${res.code}. Verify source files exist in repo raw images/.`,
            artifactPaths: [],
          };
        }
        // Mirror generated manifests into project workspace for visibility
        const repoManifestDir = path.join(
          repoPath,
          "work",
          bookSpec.level,
          "manifests",
        );
        const mirrored: string[] = [];
        if (fs.existsSync(repoManifestDir)) {
          const destDir = path.join(projectDir, "sources", "manifests");
          fs.mkdirSync(destDir, { recursive: true });
          for (const f of fs.readdirSync(repoManifestDir)) {
            if (!f.endsWith(".manifest.json")) continue;
            fs.copyFileSync(path.join(repoManifestDir, f), path.join(destDir, f));
            mirrored.push(`sources/manifests/${f}`);
          }
        }
        return {
          status: "completed",
          summary: `Exported pages/audio and ${mirrored.length} Asset Registry manifest(s) via ${bookSpec.script}.`,
          artifactPaths: mirrored,
        };
      }

      // Generic YLE pdf_prep.py run
      const planPath = path.join(projectDir, "extracted", "plan.json");
      if (fs.existsSync(planPath)) {
        const res = await this.runProcess(
          py.exe,
          [
            ...py.prefix,
            path.join(repoPath, "scripts", "pdf_prep.py"),
            "run",
            "--plan",
            planPath,
            "--out",
            path.join(projectDir, "extracted"),
          ],
          repoPath,
          project,
          "pdf_prep.py run",
          secretNeedles,
        );
        if (res.code !== 0) {
          return {
            status: "failed",
            summary: "pdf_prep.py run failed.",
            errorMessage: `scripts/pdf_prep.py run exited with code ${res.code}.`,
            artifactPaths: [],
          };
        }
        return {
          status: "completed",
          summary:
            "Exported R2-ready media, text.txt, and ai-pack extracts into isolated project workspace.",
          artifactPaths: ["extracted/plan.json"],
        };
      }

      // Generic KET/PET/IELTS: essential visuals already extracted by pdfInspect
      const visualsDir = path.join(projectDir, "extracted", "essential-visuals");
      const visualCount = fs.existsSync(visualsDir)
        ? fs.readdirSync(visualsDir).length
        : 0;
      return {
        status: "requires_review",
        summary: `Staged ${visualCount} essential visual asset(s). Export an AI Pack to author ExamData JSON externally, or attach a verified R2 manifest.`,
        artifactPaths:
          visualCount > 0 ? ["extracted/extraction-report.json"] : [],
      };
    }

    // 4. Certificate AI Pack & Authored JSON check
    if (stageId === "ai_authoring") {
      this.store.syncAllBuckets(project);
      const bookSpec = BOOK_EXPORTER_MAP[project.bookAdapter];

      // For YLE levels with plain-text answer keys and no authored JSON yet,
      // compile canonical YLE draft(s) via NEXIS Web's Golden Template compiler.
      if (
        isYleLevel(project.level) &&
        !bookSpec &&
        project.files.authored.length === 0
      ) {
        const yleCompile = compileYleDraftsFromAnswerKeys(
          project,
          projectDir,
          repoPath,
        );
        if (yleCompile) {
          this.store.syncAllBuckets(project);
          const artifacts = [yleCompile.reportRelativePath];

          if (yleCompile.keyBlockerCount > 0 && yleCompile.compiledFiles.length === 0) {
            return {
              status: "requires_review",
              summary: `YLE answer key parsing found ${yleCompile.keyBlockerCount} blocker(s) against ${yleCompile.templateId}. Inspect ${yleCompile.reportRelativePath} and fix key formatting before compiling.`,
              artifactPaths: artifacts,
            };
          }

          const report = inspectAuthoredExams(project, projectDir, repoPath);
          project.validation = report;
          artifacts.push("reports/validation-report.json");
          return {
            status:
              report.invalidFiles > 0 || yleCompile.keyBlockerCount > 0
                ? "requires_review"
                : "completed",
            summary: `Compiled ${yleCompile.compiledFiles.length} canonical ${yleCompile.templateId} draft(s) from answer keys (${report.validFiles} valid, ${report.invalidFiles} requiring review/coordinates).`,
            artifactPaths: artifacts,
          };
        }
      }

      if (project.files.authored.length > 0) {
        const artifacts = ["reports/validation-report.json"];
        if (isYleLevel(project.level)) {
          const keyCheck = parseYleAnswerKeys(project, projectDir);
          if (keyCheck) {
            artifacts.unshift(keyCheck.reportRelativePath);
          }
        }
        const report = inspectAuthoredExams(project, projectDir, repoPath);
        project.validation = report;
        if (report.invalidFiles > 0) {
          return {
            status: "requires_review",
            summary: `${report.totalFiles} authored file(s) present, ${report.invalidFiles} have validation errors. Replace invalid files and re-validate.`,
            artifactPaths: artifacts,
          };
        }
        return {
          status: "completed",
          summary: `${report.validFiles} externally authored ExamData file(s) validated.`,
          artifactPaths: artifacts,
        };
      }
      if (bookSpec) {
        return {
          status: "completed",
          summary: `Deterministic adapter "${project.bookAdapter}" selected; external AI authoring optional.`,
          artifactPaths: [],
        };
      }
      return {
        status: "requires_review",
        summary:
          "External AI authoring required: click EXPORT AI PACK, generate ExamData JSON with your preferred AI model, then click IMPORT AUTHORED JSON.",
        artifactPaths: project.files.aiPacks.map((p) => p.relativePath),
      };
    }

    // 5. R2 Upload & Verification
    if (stageId === "r2_upload_verify") {
      const node = requireNode();
      const manifests = findManifestFiles(projectDir, repoPath, project);
      if (manifests.length === 0) {
        return {
          status: "requires_review",
          summary:
            "No Asset Registry *.manifest.json files found. Attach a manifest or run media export first (skip if text-only exam).",
          artifactPaths: [],
        };
      }

      const args = [
        path.join(repoPath, "scripts", "upload-r2.mjs"),
        "--bucket",
        project.r2Bucket || "nexis-media",
      ];
      for (const m of manifests) {
        args.push("--manifest", m);
      }
      if (options.dryRunOnly) {
        args.push("--dry-run");
      } else {
        args.push("--verify");
      }

      const res = await this.runProcess(
        node,
        args,
        repoPath,
        project,
        "upload-r2.mjs",
        secretNeedles,
      );
      if (res.code !== 0) {
        return {
          status: "failed",
          summary: "R2 upload or HTTP verification failed.",
          errorMessage: `scripts/upload-r2.mjs exited with code ${res.code}. Check Wrangler auth and NEXT_PUBLIC_MEDIA_BASE_URL.`,
          artifactPaths: [],
        };
      }

      const stats = checkManifestsVerified(manifests);
      return {
        status: options.dryRunOnly ? "requires_review" : "completed",
        summary: options.dryRunOnly
          ? `Dry-run checked ${stats.totalAssets} asset(s) across ${manifests.length} manifest(s). Confirm full upload to push to R2.`
          : `Uploaded & verified ${stats.verifiedAssets}/${stats.totalAssets} asset(s) across ${manifests.length} manifest(s).`,
        artifactPaths: [],
      };
    }

    // 6. Dry-Run Validation (School)
    if (stageId === "dry_run_validate") {
      const node = requireNode();
      const report = inspectAuthoredExams(project, projectDir, repoPath);
      project.validation = report;

      if (report.totalFiles === 0) {
        return {
          status: "failed",
          summary: "No authored ExamData JSON files found.",
          errorMessage:
            "Import ExamData JSON or ZIP packages via IMPORT AUTHORED JSON before running dry-run validation.",
          artifactPaths: ["reports/validation-report.json"],
        };
      }

      const authoredDir = path.join(projectDir, "authored");
      const dryRunArgs = [
        "--env-file-if-exists=.env.local",
        "--import",
        "./tests/register-paths.mjs",
        "scripts/import-exams.ts",
        authoredDir,
        "--dry-run",
      ];
      if (options.allowOverwrite) {
        dryRunArgs.push("--overwrite");
      }

      const res = await this.runProcess(
        node,
        dryRunArgs,
        repoPath,
        project,
        "import:exams --dry-run",
        secretNeedles,
      );

      report.dryRunExecuted = true;
      report.dryRunPassed = res.code === 0;
      report.dryRunSummary =
        res.code === 0
          ? `Dry-run passed for ${report.totalFiles} file(s).`
          : `Dry-run reported issues (exit ${res.code}). Inspect Preview & Console.`;
      project.validation = report;

      if (res.code !== 0 || report.invalidFiles > 0) {
        return {
          status: "requires_review",
          summary: `Dry-run found ${report.errorCount} validation error(s) and ${report.duplicateCount} duplicate(s). Review before import.`,
          artifactPaths: ["reports/validation-report.json"],
        };
      }

      return {
        status: "completed",
        summary: `Dry-run passed: ${report.validFiles}/${report.totalFiles} exam(s) valid, ${report.warningCount} warning(s). Ready for Draft Import.`,
        artifactPaths: ["reports/validation-report.json"],
      };
    }

    // 7. Draft Import (School) or Compile / Draft Import (Certificate)
    if (stageId === "draft_import" || stageId === "compile_or_import") {
      const node = requireNode();
      const bookSpec =
        project.category === "certificate"
          ? BOOK_EXPORTER_MAP[project.bookAdapter]
          : undefined;

      // Certificate deterministic compiler / manifest apply path (when no authored overrides)
      if (bookSpec && project.files.authored.length === 0 && !options.dryRunOnly) {
        const manifests = findManifestFiles(projectDir, repoPath, project);
        const verifyStats = checkManifestsVerified(manifests);
        if (manifests.length === 0 || verifyStats.unverifiedAssets > 0) {
          return {
            status: "failed",
            summary: "Verified R2 manifests required before compilation.",
            errorMessage: `Refusing to compile: ${verifyStats.unverifiedAssets} unverified asset(s) (manifests found: ${manifests.length}). Run R2 Upload & Verification first.`,
            artifactPaths: [],
          };
        }

        const cmdArgs = bookSpec.compiler
          ? bookSpec.compiler
          : [
              "scripts/apply-asset-manifest.mjs",
              "--manifest-dir",
              path.join(repoPath, "work", bookSpec.level, "manifests"),
            ];

        const res = await this.runProcess(
          node,
          cmdArgs,
          repoPath,
          project,
          bookSpec.compiler ? `compile (${project.bookAdapter})` : "apply-asset-manifest.mjs",
          secretNeedles,
        );
        if (res.code !== 0) {
          return {
            status: "failed",
            summary: "Deterministic compilation failed.",
            errorMessage: `Compiler exited with code ${res.code}.`,
            artifactPaths: [],
          };
        }

        // Canonical YLE post-compile check to prevent format mismatches
        if (isYleLevel(bookSpec.level)) {
          const examIds = new Set<string>();
          for (const manifestFile of manifests) {
            try {
              const m = JSON.parse(fs.readFileSync(manifestFile, "utf8")) as {
                examId?: string;
              };
              if (m?.examId) examIds.add(m.examId);
            } catch {
              // Ignore unreadable manifest
            }
          }
          const yleCheck = validateRepoYleExams(
            bookSpec.level,
            [...examIds],
            repoPath,
          );
          if (yleCheck.blockers.length > 0) {
            const first = yleCheck.blockers[0];
            return {
              status: "failed",
              summary: `Canonical YLE validation failed after compilation (${yleCheck.blockers.length} blocker(s)).`,
              errorMessage: `${first.examId} [${first.finding.code}] ${first.finding.path}: ${first.finding.message}`,
              artifactPaths: [],
            };
          }
        }

        return {
          status: "completed",
          summary: `Compiled/updated ${project.bookAdapter} exams using verified R2 manifests.`,
          artifactPaths: [],
        };
      }

      // Authored JSON Dry-Run or Draft Import via import:exams
      const report = inspectAuthoredExams(project, projectDir, repoPath);
      project.validation = report;
      if (report.totalFiles === 0) {
        return {
          status: "failed",
          summary: "No authored ExamData JSON files to import.",
          errorMessage: "Import authored ExamData JSON files before running Draft Import.",
          artifactPaths: [],
        };
      }

      const authoredDir = path.join(projectDir, "authored");

      if (options.dryRunOnly) {
        const dryRunArgs = [
          "--env-file-if-exists=.env.local",
          "--import",
          "./tests/register-paths.mjs",
          "scripts/import-exams.ts",
          authoredDir,
          "--dry-run",
        ];
        if (options.allowOverwrite) {
          dryRunArgs.push("--overwrite");
        }

        const res = await this.runProcess(
          node,
          dryRunArgs,
          repoPath,
          project,
          "import:exams --dry-run",
          secretNeedles,
        );

        report.dryRunExecuted = true;
        report.dryRunPassed = res.code === 0 && report.invalidFiles === 0;
        report.dryRunSummary = report.dryRunPassed
          ? `Dry-run passed for ${report.totalFiles} file(s).`
          : `Dry-run reported issues (exit ${res.code}, invalid=${report.invalidFiles}). Inspect Preview & Console.`;
        project.validation = report;

        if (!report.dryRunPassed) {
          return {
            status: "requires_review",
            summary: `Dry-run found ${report.errorCount} validation error(s) and ${report.duplicateCount} duplicate(s). Review before import.`,
            artifactPaths: ["reports/validation-report.json"],
          };
        }

        return {
          status: "requires_review",
          summary: `Dry-run passed: ${report.validFiles}/${report.totalFiles} exam(s) valid, ${report.warningCount} warning(s). Confirm Draft Import to write to data/exams/.`,
          artifactPaths: ["reports/validation-report.json"],
        };
      }

      if (report.invalidFiles > 0) {
        return {
          status: "failed",
          summary: "Validation errors block import.",
          errorMessage: `${report.invalidFiles} file(s) have ExamData validation errors. Fix or replace them before importing.`,
          artifactPaths: ["reports/validation-report.json"],
        };
      }

      const importArgs = [
        "--env-file-if-exists=.env.local",
        "--import",
        "./tests/register-paths.mjs",
        "scripts/import-exams.ts",
        authoredDir,
      ];
      if (options.allowOverwrite) {
        importArgs.push("--overwrite");
      }

      const res = await this.runProcess(
        node,
        importArgs,
        repoPath,
        project,
        "import:exams (draft)",
        secretNeedles,
      );
      if (res.code !== 0) {
        return {
          status: "failed",
          summary: "Draft import failed.",
          errorMessage: `scripts/import-exams.ts exited with code ${res.code}. Existing exams were preserved unless overwrite was enabled.`,
          artifactPaths: ["reports/validation-report.json"],
        };
      }

      // Re-inspect so duplicate/repo status reflects newly created draft files
      project.validation = inspectAuthoredExams(project, projectDir, repoPath);
      return {
        status: "completed",
        summary: `Imported ${report.validFiles} exam(s) as status: "draft" and rebuilt catalog.`,
        artifactPaths: ["reports/validation-report.json"],
      };
    }

    // 8. Catalog Rebuild & Preflight Validation
    if (stageId === "catalog_validate" || stageId === "validate_and_catalog") {
      const node = requireNode();
      const catRes = await this.runProcess(
        node,
        ["scripts/build-catalog.mjs"],
        repoPath,
        project,
        "build:catalog",
        secretNeedles,
      );
      if (catRes.code !== 0) {
        return {
          status: "failed",
          summary: "Catalog rebuild failed.",
          errorMessage: `scripts/build-catalog.mjs exited with code ${catRes.code}.`,
          artifactPaths: [],
        };
      }

      const valRes = await this.runProcess(
        node,
        ["scripts/validate-exams.mjs"],
        repoPath,
        project,
        "validate:exams",
        secretNeedles,
      );
      const reportOut = path.join(projectDir, "reports", "validate-exams.log");
      fs.writeFileSync(reportOut, `${valRes.stdout}\n${valRes.stderr}\n`, "utf8");

      if (valRes.code !== 0) {
        return {
          status: "failed",
          summary: "validate:exams detected library errors.",
          errorMessage: `scripts/validate-exams.mjs exited with code ${valRes.code}. Inspect Console or reports/validate-exams.log.`,
          artifactPaths: ["reports/validate-exams.log"],
        };
      }

      return {
        status: "completed",
        summary: "Catalog rebuilt and validate:exams passed with 0 errors.",
        artifactPaths: ["reports/validate-exams.log"],
      };
    }

    // 9. Question Bank Audit & Sync
    if (stageId === "question_bank_sync") {
      const node = requireNode();
      const auditRes = await this.runProcess(
        node,
        [
          "--env-file-if-exists=.env.local",
          "--import",
          "./tests/register-paths.mjs",
          "scripts/audit-question-bank.ts",
        ],
        repoPath,
        project,
        "audit:question-bank",
        secretNeedles,
      );

      const auditReportPath = path.join(
        projectDir,
        "reports",
        "question-bank-audit.log",
      );
      fs.writeFileSync(
        auditReportPath,
        `${auditRes.stdout}\n${auditRes.stderr}\n`,
        "utf8",
      );

      if (auditRes.code !== 0) {
        return {
          status: "failed",
          summary: "Question Bank audit failed.",
          errorMessage: `scripts/audit-question-bank.ts exited with code ${auditRes.code}. Resolve audit issues before syncing Supabase.`,
          artifactPaths: ["reports/question-bank-audit.log"],
        };
      }

      if (options.dryRunOnly) {
        return {
          status: "requires_review",
          summary:
            "Question Bank audit passed (dry-run). Confirm sync to push metadata to Supabase.",
          artifactPaths: ["reports/question-bank-audit.log"],
        };
      }

      const syncRes = await this.runProcess(
        node,
        [
          "--env-file-if-exists=.env.local",
          "--import",
          "./tests/register-paths.mjs",
          "scripts/sync-question-bank.ts",
        ],
        repoPath,
        project,
        "sync:question-bank",
        secretNeedles,
      );

      if (syncRes.code !== 0) {
        return {
          status: "failed",
          summary: "Question Bank Supabase sync failed.",
          errorMessage: `scripts/sync-question-bank.ts exited with code ${syncRes.code}. Check Supabase configuration in .env.local.`,
          artifactPaths: ["reports/question-bank-audit.log"],
        };
      }

      return {
        status: "completed",
        summary:
          "Question Bank audit passed and metadata synchronized to Supabase (verified classifications preserved).",
        artifactPaths: ["reports/question-bank-audit.log"],
      };
    }

    throw new Error(`Unsupported pipeline stage: ${stageId}`);
  }

  /**
   * Runs all remaining eligible non-mutating stages in sequence.
   * Stops automatically before any stage requiring explicit confirmation,
   * manual review, or upon failure.
   */
  async runRemainingEligible(
    projectId: string,
    repoPath: string,
  ): Promise<StageRunResult> {
    let project = this.store.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);

    let ranCount = 0;
    for (const stage of project.stages) {
      if (stage.status === "completed") continue;
      if (stage.requiresConfirmation) {
        return {
          ok: true,
          project,
          requiresConfirmation: true,
          message: `Paused before "${stage.label}" — explicit confirmation required.`,
        };
      }
      if (stage.status === "requires_review") {
        return {
          ok: true,
          project,
          message: `Paused at "${stage.label}" — manual review required before continuing.`,
        };
      }

      const res = await this.runStage(projectId, stage.id, repoPath);
      project = res.project;
      ranCount += 1;

      const updatedStage = project.stages.find((s) => s.id === stage.id);
      if (!res.ok || updatedStage?.status !== "completed") {
        return {
          ok: res.ok,
          project,
          message: `Stopped after "${stage.label}": ${res.message}`,
        };
      }
    }

    return {
      ok: true,
      project,
      message:
        ranCount > 0
          ? `Completed ${ranCount} eligible stage(s).`
          : "No remaining automatic stages to run.",
    };
  }
}
