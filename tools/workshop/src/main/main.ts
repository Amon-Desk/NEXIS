import path from "node:path";
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  type IpcMainInvokeEvent,
  shell,
} from "electron";
import { redactSensitiveText } from "../shared/redact.ts";
import type {
  CreateProjectInput,
  FileBucket,
  RunStageOptions,
  WorkshopSettings,
} from "../shared/types.ts";
import { buildPortableAiPack, importAuthoredSources } from "./aiPack.ts";
import {
  collectEnvSecretNeedles,
  runEnvironmentReadinessCheck,
} from "./envCheck.ts";
import { PipelineRunner } from "./pipeline.ts";
import { ProjectStore } from "./projectStore.ts";
import {
  assertSafeId,
  assertWithinDirectory,
  isAllowedIpcSender,
} from "./security.ts";
import { SettingsStore } from "./settingsStore.ts";
import { inspectAuthoredExams } from "./validator.ts";

const DEV_URL = process.env.WORKSHOP_DEV_URL;
let mainWindow: BrowserWindow | null = null;
let settingsStore: SettingsStore;
let projectStore: ProjectStore;
let pipelineRunner: PipelineRunner;

function assertSender(event: IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url;
  if (!isAllowedIpcSender(url, DEV_URL)) {
    throw new Error(`Rejected IPC call from unauthorized origin: ${url ?? "(none)"}`);
  }
}

function registerSecureHandler<TArgs extends unknown[], TResult>(
  channel: string,
  fn: (event: IpcMainInvokeEvent, ...args: TArgs) => Promise<TResult> | TResult,
): void {
  ipcMain.handle(channel, async (event, ...args) => {
    assertSender(event);
    return fn(event, ...(args as TArgs));
  });
}

function sendToRenderer(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createMainWindow(): void {
  const preloadPath = path.join(__dirname, "preload.cjs");
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    backgroundColor: "#0B0C0D",
    title: "NEXIS // WORKSHOP",
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // Block navigation to arbitrary external URLs and popups
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedIpcSender(url, DEV_URL)) {
      event.preventDefault();
    }
  });

  if (DEV_URL) {
    void mainWindow.loadURL(DEV_URL);
  } else {
    const rendererHtml = path.join(__dirname, "../renderer/index.html");
    void mainWindow.loadFile(rendererHtml);
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  registerSecureHandler("workshop:getSettings", () => settingsStore.load());

  registerSecureHandler(
    "workshop:updateSettings",
    (_event, patch: Partial<WorkshopSettings>) => {
      const updated = settingsStore.save(patch);
      projectStore.setWorkspaceDir(updated.workspaceDir);
      return updated;
    },
  );

  registerSecureHandler("workshop:pickDirectory", async (_event, title: string) => {
    const win = mainWindow ?? undefined;
    const opts: Electron.OpenDialogOptions = {
      title: typeof title === "string" ? title : "Select Directory",
      properties: ["openDirectory", "createDirectory"],
    };
    const res = win
      ? await dialog.showOpenDialog(win, opts)
      : await dialog.showOpenDialog(opts);
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  registerSecureHandler(
    "workshop:pickFiles",
    async (
      _event,
      options: {
        title: string;
        filters?: { name: string; extensions: string[] }[];
        multi?: boolean;
      },
    ) => {
      const win = mainWindow ?? undefined;
      const props: Array<"openFile" | "multiSelections"> = ["openFile"];
      if (options?.multi !== false) props.push("multiSelections");
      const dialogOpts: Electron.OpenDialogOptions = {
        title: options?.title || "Select Files",
        filters: options?.filters,
        properties: props,
      };
      const res = win
        ? await dialog.showOpenDialog(win, dialogOpts)
        : await dialog.showOpenDialog(dialogOpts);
      if (res.canceled) return [];
      return res.filePaths;
    },
  );

  registerSecureHandler(
    "workshop:checkEnvironment",
    async (_event, repoPath?: string) => {
      const target =
        typeof repoPath === "string" && repoPath.trim()
          ? repoPath.trim()
          : settingsStore.load().repoPath;
      return runEnvironmentReadinessCheck(target);
    },
  );

  registerSecureHandler("workshop:listProjects", () => projectStore.listProjects());

  registerSecureHandler("workshop:getProject", (_event, projectId: string) => {
    assertSafeId(projectId, "projectId");
    const project = projectStore.getProject(projectId);
    if (project) {
      projectStore.syncAllBuckets(project);
    }
    return project;
  });

  registerSecureHandler(
    "workshop:createProject",
    (_event, input: CreateProjectInput) => {
      const settings = settingsStore.load();
      const created = projectStore.createProject({
        ...input,
        r2Bucket: input.r2Bucket || settings.defaultR2Bucket,
      });
      settingsStore.save({ lastProjectId: created.id });
      return created;
    },
  );

  registerSecureHandler("workshop:duplicateProject", (_event, projectId: string) => {
    assertSafeId(projectId, "projectId");
    return projectStore.duplicateProject(projectId);
  });

  registerSecureHandler(
    "workshop:updateProjectMeta",
    (
      _event,
      projectId: string,
      patch: Parameters<ProjectStore["updateProjectMeta"]>[1],
    ) => {
      assertSafeId(projectId, "projectId");
      return projectStore.updateProjectMeta(projectId, patch);
    },
  );

  registerSecureHandler(
    "workshop:openProjectFolder",
    async (_event, projectId: string) => {
      assertSafeId(projectId, "projectId");
      const dir = projectStore.getProjectDir(projectId);
      await shell.openPath(dir);
    },
  );

  registerSecureHandler(
    "workshop:revealArtifact",
    async (_event, projectId: string, relativePath: string) => {
      assertSafeId(projectId, "projectId");
      const dir = projectStore.getProjectDir(projectId);
      const target = assertWithinDirectory(dir, path.join(dir, relativePath));
      shell.showItemInFolder(target);
    },
  );

  registerSecureHandler(
    "workshop:readArtifactPreview",
    (_event, projectId: string, relativePath: string) => {
      assertSafeId(projectId, "projectId");
      return projectStore.readArtifactPreview(projectId, relativePath);
    },
  );

  registerSecureHandler(
    "workshop:addSourceFiles",
    (
      _event,
      projectId: string,
      bucket: "pdfs" | "audio" | "keys" | "manifests" | "vocabSources",
      sourcePaths: string[],
    ) => {
      assertSafeId(projectId, "projectId");
      if (
        !["pdfs", "audio", "keys", "manifests", "vocabSources"].includes(bucket)
      ) {
        throw new Error(`Invalid source bucket: ${String(bucket)}`);
      }
      const updated = projectStore.addSourceFiles(projectId, bucket, sourcePaths);
      sendToRenderer("workshop:projectUpdated", updated);
      return updated;
    },
  );

  registerSecureHandler(
    "workshop:removeProjectFile",
    (_event, projectId: string, bucket: FileBucket, fileId: string) => {
      assertSafeId(projectId, "projectId");
      const updated = projectStore.removeProjectFile(projectId, bucket, fileId);
      if (bucket === "authored") {
        const settings = settingsStore.load();
        updated.validation = inspectAuthoredExams(
          updated,
          projectStore.getProjectDir(projectId),
          settings.repoPath,
        );
        projectStore.writeManifestAtomic(updated);
      }
      sendToRenderer("workshop:projectUpdated", updated);
      return updated;
    },
  );

  registerSecureHandler("workshop:exportAiPack", (_event, projectId: string) => {
    assertSafeId(projectId, "projectId");
    const project = projectStore.getProject(projectId);
    if (!project) throw new Error(`Project not found: ${projectId}`);
    const settings = settingsStore.load();
    const projectDir = projectStore.ensureProjectDirectories(projectId);
    const secretNeedles = collectEnvSecretNeedles(settings.repoPath);

    const res = buildPortableAiPack(project, projectDir, settings.repoPath);
    projectStore.syncAllBuckets(project);
    const entry = projectStore.appendConsoleEntry(
      project,
      {
        level: "artifact",
        operation: "EXPORT AI PACK",
        message: `Generated portable AI Pack (${res.includedFiles.length} file(s)): ${res.relativePath}`,
        artifactPath: res.relativePath,
      },
      secretNeedles,
    );
    projectStore.writeManifestAtomic(project);
    sendToRenderer("workshop:consoleLog", { ...entry, projectId });
    sendToRenderer("workshop:projectUpdated", project);
    return { ok: true, ...res, project };
  });

  registerSecureHandler(
    "workshop:importAuthoredFiles",
    (
      _event,
      projectId: string,
      sourcePaths: string[],
      replaceFileName?: string,
    ) => {
      assertSafeId(projectId, "projectId");
      const project = projectStore.getProject(projectId);
      if (!project) throw new Error(`Project not found: ${projectId}`);
      const settings = settingsStore.load();
      const projectDir = projectStore.ensureProjectDirectories(projectId);
      const secretNeedles = collectEnvSecretNeedles(settings.repoPath);

      const imported = importAuthoredSources(
        projectDir,
        sourcePaths,
        replaceFileName,
      );
      projectStore.syncAllBuckets(project);
      projectStore.markIntakeCompletedAndInvalidate(project, "authored");

      // Immediately run canonical ExamData validation & preview inspection
      project.validation = inspectAuthoredExams(
        project,
        projectDir,
        settings.repoPath,
      );

      // Update Certificate ai_authoring stage status if applicable
      const aiStage = project.stages.find((s) => s.id === "ai_authoring");
      if (aiStage && imported.importedFiles.length > 0) {
        aiStage.status =
          project.validation.invalidFiles > 0 ? "requires_review" : "completed";
        aiStage.lastRunAt = new Date().toISOString();
        aiStage.summary = `${project.validation.validFiles}/${project.validation.totalFiles} authored ExamData file(s) valid.`;
      }

      const entry = projectStore.appendConsoleEntry(
        project,
        {
          level: project.validation.invalidFiles > 0 ? "warn" : "success",
          operation: "IMPORT AUTHORED JSON",
          message: `Imported ${imported.importedFiles.length} file(s) (valid=${project.validation.validFiles}, invalid=${project.validation.invalidFiles}, warnings=${project.validation.warningCount}).`,
        },
        secretNeedles,
      );
      projectStore.writeManifestAtomic(project);
      sendToRenderer("workshop:consoleLog", { ...entry, projectId });
      sendToRenderer("workshop:projectUpdated", project);

      return {
        ok: imported.importedFiles.length > 0,
        importedFiles: imported.importedFiles,
        skippedFiles: imported.skippedFiles,
        project,
      };
    },
  );

  registerSecureHandler(
    "workshop:validateProjectAuthored",
    async (_event, projectId: string, runRepoDryRun?: boolean) => {
      assertSafeId(projectId, "projectId");
      const settings = settingsStore.load();
      if (runRepoDryRun) {
        const existing = projectStore.getProject(projectId);
        if (!existing) throw new Error(`Project not found: ${projectId}`);
        const dryRunStageId =
          existing.category === "school"
            ? "dry_run_validate"
            : "compile_or_import";
        const res = await pipelineRunner.runStage(
          projectId,
          dryRunStageId,
          settings.repoPath,
          { dryRunOnly: true },
        );
        return res.project;
      }
      const project = projectStore.getProject(projectId);
      if (!project) throw new Error(`Project not found: ${projectId}`);
      const projectDir = projectStore.getProjectDir(projectId);
      project.validation = inspectAuthoredExams(
        project,
        projectDir,
        settings.repoPath,
      );
      projectStore.writeManifestAtomic(project);
      sendToRenderer("workshop:projectUpdated", project);
      return project;
    },
  );

  registerSecureHandler(
    "workshop:runStage",
    async (
      _event,
      projectId: string,
      stageId: string,
      options?: RunStageOptions,
    ) => {
      assertSafeId(projectId, "projectId");
      const settings = settingsStore.load();
      return pipelineRunner.runStage(
        projectId,
        stageId,
        settings.repoPath,
        options,
      );
    },
  );

  registerSecureHandler(
    "workshop:runRemainingEligible",
    async (_event, projectId: string) => {
      assertSafeId(projectId, "projectId");
      const settings = settingsStore.load();
      return pipelineRunner.runRemainingEligible(projectId, settings.repoPath);
    },
  );

  registerSecureHandler("workshop:cancelActiveOperation", () =>
    pipelineRunner.cancelActiveOperation(),
  );

  registerSecureHandler("workshop:getActiveOperation", () =>
    pipelineRunner.getActiveOperation(),
  );

  registerSecureHandler(
    "workshop:clearConsoleHistory",
    (_event, projectId: string) => {
      assertSafeId(projectId, "projectId");
      const updated = projectStore.clearConsoleHistory(projectId);
      sendToRenderer("workshop:projectUpdated", updated);
      return updated;
    },
  );

  registerSecureHandler(
    "workshop:copySanitizedLogs",
    (_event, projectId: string) => {
      assertSafeId(projectId, "projectId");
      const project = projectStore.getProject(projectId);
      if (!project) throw new Error(`Project not found: ${projectId}`);
      const settings = settingsStore.load();
      const needles = collectEnvSecretNeedles(settings.repoPath);
      const raw = project.consoleHistory
        .map(
          (l) =>
            `[${l.timestamp}] [${l.level.toUpperCase()}] [${l.operation}] ${l.message}`,
        )
        .join("\n");
      const sanitized = redactSensitiveText(raw, needles);
      clipboard.writeText(sanitized);
      return { copiedChars: sanitized.length };
    },
  );
}

app.whenReady().then(() => {
  settingsStore = new SettingsStore(app.getPath("userData"));
  const initialSettings = settingsStore.load();
  projectStore = new ProjectStore(initialSettings.workspaceDir);
  pipelineRunner = new PipelineRunner(projectStore, {
    onLog: (entry) => sendToRenderer("workshop:consoleLog", entry),
    onProjectUpdated: (project) =>
      sendToRenderer("workshop:projectUpdated", project),
    onOperationState: (info) => sendToRenderer("workshop:operationState", info),
  });

  registerIpcHandlers();
  createMainWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
