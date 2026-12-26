import { contextBridge, ipcRenderer, webUtils } from "electron";
import type {
  ActiveOperationInfo,
  ConsoleLogEntry,
  CreateProjectInput,
  FileBucket,
  ProjectManifest,
  RunStageOptions,
  WorkshopApi,
  WorkshopSettings,
} from "../shared/types.ts";

// Extend WorkshopApi helper for resolving File objects from drag-and-drop safely in sandboxed renderer
interface ExtendedWorkshopApi extends WorkshopApi {
  getPathForFile: (file: File) => string;
}

const api: ExtendedWorkshopApi = {
  getPathForFile: (file: File) => webUtils.getPathForFile(file),

  getSettings: () => ipcRenderer.invoke("workshop:getSettings"),
  updateSettings: (patch: Partial<WorkshopSettings>) =>
    ipcRenderer.invoke("workshop:updateSettings", patch),
  pickDirectory: (title: string) =>
    ipcRenderer.invoke("workshop:pickDirectory", title),
  pickFiles: (options) => ipcRenderer.invoke("workshop:pickFiles", options),
  checkEnvironment: (repoPath?: string) =>
    ipcRenderer.invoke("workshop:checkEnvironment", repoPath),

  listProjects: () => ipcRenderer.invoke("workshop:listProjects"),
  getProject: (projectId: string) =>
    ipcRenderer.invoke("workshop:getProject", projectId),
  createProject: (input: CreateProjectInput) =>
    ipcRenderer.invoke("workshop:createProject", input),
  duplicateProject: (projectId: string) =>
    ipcRenderer.invoke("workshop:duplicateProject", projectId),
  updateProjectMeta: (projectId, patch) =>
    ipcRenderer.invoke("workshop:updateProjectMeta", projectId, patch),
  openProjectFolder: (projectId: string) =>
    ipcRenderer.invoke("workshop:openProjectFolder", projectId),
  revealArtifact: (projectId: string, relativePath: string) =>
    ipcRenderer.invoke("workshop:revealArtifact", projectId, relativePath),
  readArtifactPreview: (projectId: string, relativePath: string) =>
    ipcRenderer.invoke("workshop:readArtifactPreview", projectId, relativePath),

  addSourceFiles: (projectId, bucket, sourcePaths) =>
    ipcRenderer.invoke("workshop:addSourceFiles", projectId, bucket, sourcePaths),
  removeProjectFile: (projectId: string, bucket: FileBucket, fileId: string) =>
    ipcRenderer.invoke("workshop:removeProjectFile", projectId, bucket, fileId),

  exportAiPack: (projectId: string) =>
    ipcRenderer.invoke("workshop:exportAiPack", projectId),
  importAuthoredFiles: (projectId, sourcePaths, replaceFileName) =>
    ipcRenderer.invoke(
      "workshop:importAuthoredFiles",
      projectId,
      sourcePaths,
      replaceFileName,
    ),
  validateProjectAuthored: (projectId: string, runRepoDryRun?: boolean) =>
    ipcRenderer.invoke("workshop:validateProjectAuthored", projectId, runRepoDryRun),

  runStage: (projectId: string, stageId: string, options?: RunStageOptions) =>
    ipcRenderer.invoke("workshop:runStage", projectId, stageId, options),
  runRemainingEligible: (projectId: string) =>
    ipcRenderer.invoke("workshop:runRemainingEligible", projectId),
  cancelActiveOperation: () =>
    ipcRenderer.invoke("workshop:cancelActiveOperation"),
  getActiveOperation: () => ipcRenderer.invoke("workshop:getActiveOperation"),
  clearConsoleHistory: (projectId: string) =>
    ipcRenderer.invoke("workshop:clearConsoleHistory", projectId),
  copySanitizedLogs: (projectId: string) =>
    ipcRenderer.invoke("workshop:copySanitizedLogs", projectId),

  onConsoleLog: (listener) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: ConsoleLogEntry & { projectId: string },
    ) => listener(payload);
    ipcRenderer.on("workshop:consoleLog", handler);
    return () => ipcRenderer.removeListener("workshop:consoleLog", handler);
  },
  onProjectUpdated: (listener) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: ProjectManifest,
    ) => listener(payload);
    ipcRenderer.on("workshop:projectUpdated", handler);
    return () => ipcRenderer.removeListener("workshop:projectUpdated", handler);
  },
  onOperationState: (listener) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: ActiveOperationInfo,
    ) => listener(payload);
    ipcRenderer.on("workshop:operationState", handler);
    return () => ipcRenderer.removeListener("workshop:operationState", handler);
  },
};

contextBridge.exposeInMainWorld("workshop", api);
