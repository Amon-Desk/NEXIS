import React, { useCallback, useEffect, useState } from "react";
import type {
  ActiveOperationInfo,
  CreateProjectInput,
  EnvReadinessReport,
  ProjectManifest,
  WorkshopSettings,
} from "../shared/types.ts";
import { FolderIcon, LayersIcon, SettingsIcon } from "./components/Icons.tsx";
import { ProjectsView } from "./components/ProjectsView.tsx";
import { SettingsView } from "./components/SettingsView.tsx";
import { SetupScreen } from "./components/SetupScreen.tsx";
import { WorkspaceView } from "./components/WorkspaceView.tsx";

type MainSection = "projects" | "workspace" | "settings";

export function App() {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<WorkshopSettings | null>(null);
  const [envReport, setEnvReport] = useState<EnvReadinessReport | null>(null);
  const [checkingEnv, setCheckingEnv] = useState(false);

  const [section, setSection] = useState<MainSection>("projects");
  const [projects, setProjects] = useState<ProjectManifest[]>([]);
  const [activeProject, setActiveProject] = useState<ProjectManifest | null>(null);
  const [activeOp, setActiveOp] = useState<ActiveOperationInfo>({
    running: false,
    projectId: null,
    stageId: null,
    label: null,
    startedAt: null,
  });

  const refreshEnv = useCallback(async (repoPath?: string) => {
    setCheckingEnv(true);
    try {
      const report = await window.workshop.checkEnvironment(repoPath);
      setEnvReport(report);
      return report;
    } finally {
      setCheckingEnv(false);
    }
  }, []);

  const refreshProjects = useCallback(async () => {
    const list = await window.workshop.listProjects();
    setProjects(list);
    return list;
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [loadedSettings, op] = await Promise.all([
        window.workshop.getSettings(),
        window.workshop.getActiveOperation(),
      ]);
      if (!mounted) return;
      setSettings(loadedSettings);
      setActiveOp(op);

      const env = await refreshEnv(loadedSettings.repoPath);
      if (!mounted) return;

      const list = await refreshProjects();
      if (!mounted) return;

      if (loadedSettings.lastProjectId) {
        const found = list.find((p) => p.id === loadedSettings.lastProjectId);
        if (found) {
          setActiveProject(found);
          if (loadedSettings.setupCompleted && env.repoValid) {
            setSection("workspace");
          }
        }
      }
      setLoading(false);
    })();

    const offLog = window.workshop.onConsoleLog((entry) => {
      setActiveProject((prev) => {
        if (!prev || prev.id !== entry.projectId) return prev;
        if (prev.consoleHistory.some((l) => l.id === entry.id)) return prev;
        return {
          ...prev,
          consoleHistory: [...prev.consoleHistory.slice(-399), entry],
        };
      });
    });

    const offUpdated = window.workshop.onProjectUpdated((updated) => {
      setProjects((prev) =>
        prev.some((p) => p.id === updated.id)
          ? prev.map((p) => (p.id === updated.id ? updated : p))
          : [updated, ...prev],
      );
      setActiveProject((prev) => (prev?.id === updated.id ? updated : prev));
    });

    const offOp = window.workshop.onOperationState((info) => {
      setActiveOp(info);
    });

    return () => {
      mounted = false;
      offLog();
      offUpdated();
      offOp();
    };
  }, [refreshEnv, refreshProjects]);

  const handleUpdateSettings = async (patch: Partial<WorkshopSettings>) => {
    const updated = await window.workshop.updateSettings(patch);
    setSettings(updated);
    await refreshEnv(updated.repoPath);
    if (patch.workspaceDir) {
      await refreshProjects();
    }
  };

  const handleSelectSetupRepo = async (repoPath: string) => {
    const updated = await window.workshop.updateSettings({ repoPath });
    setSettings(updated);
    await refreshEnv(updated.repoPath);
  };

  const handleCompleteSetup = async () => {
    const updated = await window.workshop.updateSettings({ setupCompleted: true });
    setSettings(updated);
    setSection(activeProject ? "workspace" : "projects");
  };

  const handleOpenProject = async (projectId: string) => {
    const full = await window.workshop.getProject(projectId);
    if (!full) return;
    setActiveProject(full);
    await window.workshop.updateSettings({ lastProjectId: full.id });
    setSection("workspace");
  };

  const handleCreateProject = async (input: CreateProjectInput) => {
    const created = await window.workshop.createProject(input);
    setProjects((prev) => [created, ...prev]);
    setActiveProject(created);
    setSection("workspace");
  };

  const handleDuplicateProject = async (projectId: string) => {
    const copy = await window.workshop.duplicateProject(projectId);
    setProjects((prev) => [copy, ...prev]);
  };

  const handleToggleArchive = async (project: ProjectManifest) => {
    const nextStatus = project.status === "archived" ? "active" : "archived";
    const updated = await window.workshop.updateProjectMeta(project.id, {
      status: nextStatus,
    });
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    if (activeProject?.id === updated.id) setActiveProject(updated);
  };

  if (loading || !settings) {
    return (
      <div
        style={{
          height: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-mono)",
          color: "var(--muted)",
        }}
      >
        INITIALIZING NEXIS // WORKSHOP...
      </div>
    );
  }

  // First-launch setup screen when repository is not yet connected or setup not completed
  if (!settings.setupCompleted || !settings.repoPath) {
    return (
      <SetupScreen
        settings={settings}
        envReport={envReport}
        checking={checkingEnv}
        onSelectRepo={handleSelectSetupRepo}
        onRefreshEnv={() => refreshEnv(settings.repoPath).then(() => undefined)}
        onContinue={handleCompleteSetup}
      />
    );
  }

  const activeCategory =
    section === "workspace" && activeProject?.category === "school"
      ? "school"
      : "certificate";

  return (
    <div className="workshop-shell" data-category={activeCategory}>
      <aside className="sidebar">
        <div className="brand-block">
          <div className="brand-kicker">NEXIS // PRODUCTION</div>
          <div className="brand-title">WORKSHOP</div>
        </div>

        <nav className="nav-list" aria-label="Primary Workspaces">
          <button
            type="button"
            className={`nav-btn ${section === "projects" ? "active" : ""}`}
            onClick={() => setSection("projects")}
          >
            <FolderIcon /> Projects
          </button>
          <button
            type="button"
            className={`nav-btn ${section === "workspace" ? "active" : ""}`}
            disabled={!activeProject}
            onClick={() => activeProject && setSection("workspace")}
          >
            <LayersIcon /> Workspace
          </button>
          <button
            type="button"
            className={`nav-btn ${section === "settings" ? "active" : ""}`}
            onClick={() => setSection("settings")}
          >
            <SettingsIcon /> Settings
          </button>
        </nav>

        {activeProject && (
          <div
            style={{
              margin: "8px",
              padding: "10px",
              border: "1px solid var(--border)",
              background: "var(--bg)",
            }}
          >
            <div className="mono muted" style={{ fontSize: 10 }}>
              ACTIVE PROJECT
            </div>
            <div
              style={{
                fontWeight: 700,
                fontSize: 12,
                marginTop: 3,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {activeProject.name}
            </div>
            <div className="mono muted" style={{ fontSize: 10.5, marginTop: 2 }}>
              {activeProject.category === "school"
                ? `SCHOOL G${activeProject.grade ?? "?"} HK${activeProject.semester ?? "?"}`
                : activeProject.level.toUpperCase()}
            </div>
          </div>
        )}

        <div className="sidebar-footer">
          <div>
            <span
              className={`status-dot ${envReport?.repoValid ? "ok" : "error"}`}
            />
            {envReport?.repoValid ? "NEXIS REPO READY" : "REPO DISCONNECTED"}
          </div>
          <div style={{ marginTop: 4, color: "var(--muted-dim)" }}>
            {activeOp.running ? `BUSY: ${activeOp.label}` : "IDLE · LOCAL DESKTOP"}
          </div>
        </div>
      </aside>

      {section === "projects" && (
        <ProjectsView
          projects={projects}
          activeProjectId={activeProject?.id ?? null}
          onOpenProject={(id) => void handleOpenProject(id)}
          onCreateProject={handleCreateProject}
          onDuplicateProject={handleDuplicateProject}
          onToggleArchive={handleToggleArchive}
          onOpenFolder={(id) => window.workshop.openProjectFolder(id)}
        />
      )}

      {section === "workspace" && activeProject && (
        <WorkspaceView
          project={activeProject}
          activeOp={activeOp}
          onProjectChange={(updated) => {
            setActiveProject(updated);
            setProjects((prev) =>
              prev.map((p) => (p.id === updated.id ? updated : p)),
            );
          }}
          onBackToProjects={() => setSection("projects")}
        />
      )}

      {section === "settings" && (
        <SettingsView
          settings={settings}
          envReport={envReport}
          checking={checkingEnv}
          onUpdateSettings={handleUpdateSettings}
          onRefreshEnv={() => refreshEnv(settings.repoPath).then(() => undefined)}
        />
      )}
    </div>
  );
}
