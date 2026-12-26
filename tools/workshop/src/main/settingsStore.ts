import fs from "node:fs";
import path from "node:path";
import type { WorkshopSettings } from "../shared/types.ts";

const DEFAULT_R2_BUCKET = "nexis-media";

export class SettingsStore {
  private readonly settingsPath: string;
  private readonly defaultWorkspaceDir: string;

  constructor(userDataDir: string) {
    this.settingsPath = path.join(userDataDir, "settings.json");
    this.defaultWorkspaceDir = path.join(userDataDir, "workspace");
  }

  getDefaultSettings(): WorkshopSettings {
    return {
      repoPath: "",
      workspaceDir: this.defaultWorkspaceDir,
      defaultR2Bucket: DEFAULT_R2_BUCKET,
      lastProjectId: null,
      setupCompleted: false,
    };
  }

  load(): WorkshopSettings {
    const defaults = this.getDefaultSettings();
    if (!fs.existsSync(this.settingsPath)) {
      return defaults;
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.settingsPath, "utf8")) as Partial<WorkshopSettings>;
      return {
        repoPath: typeof raw.repoPath === "string" ? raw.repoPath : defaults.repoPath,
        workspaceDir:
          typeof raw.workspaceDir === "string" && raw.workspaceDir.trim()
            ? raw.workspaceDir
            : defaults.workspaceDir,
        defaultR2Bucket:
          typeof raw.defaultR2Bucket === "string" && raw.defaultR2Bucket.trim()
            ? raw.defaultR2Bucket.trim()
            : defaults.defaultR2Bucket,
        lastProjectId:
          typeof raw.lastProjectId === "string" ? raw.lastProjectId : null,
        setupCompleted: Boolean(raw.setupCompleted),
      };
    } catch {
      return defaults;
    }
  }

  save(patch: Partial<WorkshopSettings>): WorkshopSettings {
    const current = this.load();
    const next: WorkshopSettings = {
      ...current,
      ...patch,
      workspaceDir:
        patch.workspaceDir && patch.workspaceDir.trim()
          ? path.resolve(patch.workspaceDir.trim())
          : current.workspaceDir,
      repoPath:
        patch.repoPath !== undefined
          ? patch.repoPath.trim()
            ? path.resolve(patch.repoPath.trim())
            : ""
          : current.repoPath,
      defaultR2Bucket:
        patch.defaultR2Bucket && patch.defaultR2Bucket.trim()
          ? patch.defaultR2Bucket.trim()
          : current.defaultR2Bucket,
    };

    const dir = path.dirname(this.settingsPath);
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(next.workspaceDir, { recursive: true });

    const tmpPath = `${this.settingsPath}.tmp`;
    fs.writeFileSync(tmpPath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
    fs.renameSync(tmpPath, this.settingsPath);
    return next;
  }
}
