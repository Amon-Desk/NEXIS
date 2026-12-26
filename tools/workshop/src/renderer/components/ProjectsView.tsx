import React, { useState } from "react";
import type {
  BookAdapterId,
  CertificateLevel,
  CreateProjectInput,
  ExamCategory,
  ProjectKind,
  ProjectManifest,
} from "../../shared/types.ts";

interface Props {
  projects: ProjectManifest[];
  activeProjectId: string | null;
  onOpenProject: (projectId: string) => void;
  onCreateProject: (input: CreateProjectInput) => Promise<void>;
  onDuplicateProject: (projectId: string) => Promise<void>;
  onToggleArchive: (project: ProjectManifest) => Promise<void>;
  onOpenFolder: (projectId: string) => Promise<void>;
}

const CERT_LEVELS: CertificateLevel[] = [
  "starters",
  "movers",
  "flyers",
  "ket",
  "pet",
  "ielts",
];

const ADAPTER_OPTIONS: Array<{
  id: BookAdapterId;
  label: string;
  levels: CertificateLevel[];
}> = [
  {
    id: "auto_pdf_prep",
    label: "General PDF Prep + External AI Authoring (text-first)",
    levels: ["starters", "movers", "flyers", "ket", "pet", "ielts"],
  },
  {
    id: "external_ai_authoring",
    label: "External AI Authoring / Pre-authored ExamData JSON",
    levels: ["starters", "movers", "flyers", "ket", "pet", "ielts"],
  },
  {
    id: "movers_1",
    label: "Cambridge Movers 1 Adapter (export-movers-pages.py + manifest apply)",
    levels: ["movers"],
  },
  {
    id: "flyers_1",
    label: "Cambridge Flyers 1 Adapter (export-flyers-pages.py + manifest apply)",
    levels: ["flyers"],
  },
  {
    id: "ket_1_2020",
    label: "Cambridge KET 1 (2020) Adapter (export-ket-pages.py + compile-ket.mjs)",
    levels: ["ket"],
  },
  {
    id: "ielts_19",
    label: "Cambridge IELTS 19 Adapter (export-ielts19-pages.py + compile-ielts19.mjs)",
    levels: ["ielts"],
  },
];

export function ProjectsView({
  projects,
  activeProjectId,
  onOpenProject,
  onCreateProject,
  onDuplicateProject,
  onToggleArchive,
  onOpenFolder,
}: Props) {
  const [filterCat, setFilterCat] = useState<"all" | ExamCategory>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);

  // New project form state
  const [projectKind, setProjectKind] = useState<ProjectKind>("exam");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ExamCategory>("certificate");
  const [level, setLevel] = useState<CertificateLevel>("movers");
  const [qualification, setQualification] = useState("Cambridge Movers");
  const [grade, setGrade] = useState<number>(7);
  const [semester, setSemester] = useState<1 | 2>(1);
  const [sourceIdsRaw, setSourceIdsRaw] = useState("");
  const [bookAdapter, setBookAdapter] = useState<BookAdapterId>("auto_pdf_prep");
  const [vocabSetTitle, setVocabSetTitle] = useState("");
  const [vocabTopic, setVocabTopic] = useState("");
  const [vocabSubtopic, setVocabSubtopic] = useState("");
  const [vocabCurriculum, setVocabCurriculum] = useState("Global Success");
  const [vocabUnit, setVocabUnit] = useState("");
  const [notes, setNotes] = useState("");
  const [creating, setCreating] = useState(false);

  const visible = projects.filter((p) => {
    if (!showArchived && p.status === "archived") return false;
    if (filterCat !== "all" && p.category !== filterCat) return false;
    return true;
  });

  const availableAdapters = ADAPTER_OPTIONS.filter((a) =>
    a.levels.includes(level),
  );

  const handleCategoryChange = (nextCat: ExamCategory) => {
    setCategory(nextCat);
    if (nextCat === "school") {
      setQualification("Global Success");
      setBookAdapter("external_ai_authoring");
    } else {
      setQualification(`Cambridge ${level.toUpperCase()}`);
      setBookAdapter("auto_pdf_prep");
    }
  };

  const handleLevelChange = (nextLevel: CertificateLevel) => {
    setLevel(nextLevel);
    const labelMap: Record<CertificateLevel, string> = {
      starters: "Cambridge Starters",
      movers: "Cambridge Movers",
      flyers: "Cambridge Flyers",
      ket: "Cambridge A2 Key (KET)",
      pet: "Cambridge B1 Preliminary (PET)",
      ielts: "Cambridge IELTS Academic",
    };
    setQualification(labelMap[nextLevel]);
    if (!ADAPTER_OPTIONS.find((a) => a.id === bookAdapter && a.levels.includes(nextLevel))) {
      setBookAdapter("auto_pdf_prep");
    }
  };

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const isVocab = projectKind === "vocabulary";
      await onCreateProject({
        name: name.trim(),
        projectKind,
        category,
        level: category === "school" ? "school" : level,
        qualification: qualification.trim(),
        grade: category === "school" ? grade : undefined,
        semester: category === "school" ? semester : undefined,
        sourceExamIds: isVocab
          ? []
          : sourceIdsRaw
              .split(/[,\n]/)
              .map((s) => s.trim())
              .filter(Boolean),
        bookAdapter:
          category === "school" || isVocab ? "external_ai_authoring" : bookAdapter,
        notes: notes.trim(),
        ...(isVocab
          ? {
              vocabMeta: {
                setTitle: vocabSetTitle.trim() || name.trim(),
                curriculum:
                  category === "school" ? vocabCurriculum.trim() || undefined : undefined,
                unit: category === "school" ? vocabUnit.trim() || undefined : undefined,
                topic: vocabTopic.trim() || undefined,
                subtopic:
                  category === "certificate" ? vocabSubtopic.trim() || undefined : undefined,
              },
            }
          : {}),
      });
      setShowNewModal(false);
      setProjectKind("exam");
      setName("");
      setSourceIdsRaw("");
      setVocabSetTitle("");
      setVocabTopic("");
      setVocabSubtopic("");
      setVocabUnit("");
      setNotes("");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="main-pane">
      <div className="view-header">
        <div>
          <h1 className="view-title">PROJECTS</h1>
          <div className="view-subtitle">
            {projects.filter((p) => p.status !== "archived").length} active/completed ·{" "}
            {projects.filter((p) => p.status === "archived").length} archived
          </div>
        </div>

        <div className="row">
          <div className="row" style={{ gap: 2 }}>
            {(["all", "certificate", "school"] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`btn btn-sm ${filterCat === cat ? "btn-outline-accent" : ""}`}
                onClick={() => setFilterCat(cat)}
              >
                {cat.toUpperCase()}
              </button>
            ))}
          </div>
          <label className="row mono muted" style={{ fontSize: 11, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            Archived
          </label>
          <button
            type="button"
            className="btn btn-accent"
            onClick={() => setShowNewModal(true)}
          >
            + New Project
          </button>
        </div>
      </div>

      <div className="scroll-body">
        {visible.length === 0 ? (
          <div className="panel" style={{ padding: 28, textAlign: "center" }}>
            <div className="panel-title" style={{ marginBottom: 8 }}>
              NO PRODUCTION PROJECTS FOUND
            </div>
            <div className="muted" style={{ marginBottom: 14 }}>
              Create a Certificate or School content production project to stage source files, export portable AI Packs, validate ExamData JSON, and run NEXIS pipeline scripts.
            </div>
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => setShowNewModal(true)}
            >
              + Create First Project
            </button>
          </div>
        ) : (
          <div className="panel">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Category / Scope</th>
                  <th>Pipeline Progress</th>
                  <th>Files</th>
                  <th>Updated</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => {
                  const doneCount = p.stages.filter(
                    (s) => s.status === "completed",
                  ).length;
                  const reviewCount = p.stages.filter(
                    (s) => s.status === "requires_review",
                  ).length;
                  const failedCount = p.stages.filter(
                    (s) => s.status === "failed",
                  ).length;
                  const isCurrent = p.id === activeProjectId;

                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="row">
                          <span style={{ fontWeight: 700 }}>{p.name}</span>
                          {p.projectKind === "vocabulary" && (
                            <span className="badge badge-warn">VOCABULARY</span>
                          )}
                          {isCurrent && (
                            <span className="badge badge-ok">ACTIVE</span>
                          )}
                          {p.status === "archived" && (
                            <span className="badge badge-muted">ARCHIVED</span>
                          )}
                          {p.status === "completed" && (
                            <span className="badge badge-ok">COMPLETED</span>
                          )}
                        </div>
                        <div className="mono muted" style={{ fontSize: 11 }}>
                          {p.id}
                          {p.sourceExamIds.length > 0
                            ? ` · IDs: ${p.sourceExamIds.join(", ")}`
                            : ""}
                        </div>
                      </td>
                      <td>
                        <div className="row">
                          <span
                            className={`badge ${
                              p.category === "school"
                                ? "badge-school"
                                : "badge-cert"
                            }`}
                          >
                            {p.category === "school"
                              ? `SCHOOL G${p.grade ?? "?"} HK${p.semester ?? "?"}`
                              : p.level.toUpperCase()}
                          </span>
                        </div>
                        <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                          {p.qualification}
                        </div>
                      </td>
                      <td className="mono" style={{ fontSize: 11.5 }}>
                        <div>
                          {doneCount}/{p.stages.length} stages done
                        </div>
                        {reviewCount > 0 && (
                          <span style={{ color: "var(--warn)", fontSize: 10.5 }}>
                            {reviewCount} requires review
                          </span>
                        )}
                        {failedCount > 0 && (
                          <span style={{ color: "var(--danger)", fontSize: 10.5 }}>
                            {" "}
                            {failedCount} failed
                          </span>
                        )}
                      </td>
                      <td className="mono muted" style={{ fontSize: 11 }}>
                        {p.projectKind === "vocabulary"
                          ? `VOCAB:${p.files.vocabSources?.length ?? 0}`
                          : `PDF:${p.files.pdfs.length} · AUD:${p.files.audio.length} · JSON:${p.files.authored.length}`}
                      </td>
                      <td className="mono muted" style={{ fontSize: 11 }}>
                        {p.updatedAt.slice(0, 16).replace("T", " ")}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div className="row" style={{ justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-accent"
                            onClick={() => onOpenProject(p.id)}
                          >
                            {doneCount > 0 ? "Resume" : "Open"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void onDuplicateProject(p.id)}
                          >
                            Duplicate
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void onOpenFolder(p.id)}
                          >
                            Folder
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void onToggleArchive(p)}
                          >
                            {p.status === "archived" ? "Restore" : "Archive"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showNewModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-card" onSubmit={(e) => void handleSubmitNew(e)}>
            <div className="modal-header">
              <span className="panel-title">NEW CONTENT PRODUCTION PROJECT</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowNewModal(false)}
              >
                ESC
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label className="field-label">Project Type</label>
                <div className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${projectKind === "exam" ? "btn-outline-accent" : ""}`}
                    onClick={() => setProjectKind("exam")}
                  >
                    Examination Pipeline
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${projectKind === "vocabulary" ? "btn-outline-accent" : ""}`}
                    onClick={() => setProjectKind("vocabulary")}
                  >
                    Vocabulary Bulk Import
                  </button>
                </div>
              </div>

              <div className="field">
                <label className="field-label">Project Name</label>
                <input
                  className="input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    projectKind === "vocabulary"
                      ? "e.g., Grade 8 Unit 3 Teenagers Vocabulary"
                      : "e.g., Global Success 7 HK1 Batch 04 or Movers 2 Tests 1-3"
                  }
                />
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="field-label">Examination Category</label>
                  <select
                    className="select"
                    value={category}
                    onChange={(e) =>
                      handleCategoryChange(e.target.value as ExamCategory)
                    }
                  >
                    <option value="certificate">Certificate (Cambridge / IELTS)</option>
                    <option value="school">School (Grades 1–12)</option>
                  </select>
                </div>

                {category === "certificate" ? (
                  <div className="field">
                    <label className="field-label">Certificate Level</label>
                    <select
                      className="select"
                      value={level}
                      onChange={(e) =>
                        handleLevelChange(e.target.value as CertificateLevel)
                      }
                    >
                      {CERT_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="grid-2">
                    <div className="field">
                      <label className="field-label">Grade (1–12)</label>
                      <select
                        className="select"
                        value={grade}
                        onChange={(e) => setGrade(Number(e.target.value))}
                      >
                        {Array.from({ length: 12 }, (_, idx) => idx + 1).map(
                          (g) => (
                            <option key={g} value={g}>
                              Grade {g}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                    <div className="field">
                      <label className="field-label">Semester</label>
                      <select
                        className="select"
                        value={semester}
                        onChange={(e) =>
                          setSemester(Number(e.target.value) as 1 | 2)
                        }
                      >
                        <option value={1}>Semester 1 (HK1)</option>
                        <option value={2}>Semester 2 (HK2)</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              <div className="field">
                <label className="field-label">Qualification / Curriculum</label>
                <input
                  className="input"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="Global Success / Cambridge Movers / IELTS Academic 19"
                />
              </div>

              {projectKind === "exam" ? (
                <>
                  {category === "certificate" && (
                    <div className="field">
                      <label className="field-label">Pipeline Adapter Mode</label>
                      <select
                        className="select"
                        value={bookAdapter}
                        onChange={(e) =>
                          setBookAdapter(e.target.value as BookAdapterId)
                        }
                      >
                        {availableAdapters.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="field">
                    <label className="field-label">
                      Source Examination IDs (comma-separated, optional)
                    </label>
                    <input
                      className="input input-mono"
                      value={sourceIdsRaw}
                      onChange={(e) => setSourceIdsRaw(e.target.value)}
                      placeholder={
                        category === "school"
                          ? "g7-hk1-gs11, g7-hk1-gs12"
                          : "mv2-01, mv2-02, mv2-03"
                      }
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="field">
                    <label className="field-label">
                      Default Draft Set Title (batch-level)
                    </label>
                    <input
                      className="input"
                      value={vocabSetTitle}
                      onChange={(e) => setVocabSetTitle(e.target.value)}
                      placeholder={
                        category === "school"
                          ? "e.g., Teenagers"
                          : "e.g., Public Transport"
                      }
                    />
                  </div>
                  {category === "school" ? (
                    <div className="grid-2">
                      <div className="field">
                        <label className="field-label">Curriculum / Textbook</label>
                        <input
                          className="input"
                          value={vocabCurriculum}
                          onChange={(e) => setVocabCurriculum(e.target.value)}
                          placeholder="Global Success"
                        />
                      </div>
                      <div className="field">
                        <label className="field-label">Unit (optional override per row)</label>
                        <input
                          className="input"
                          value={vocabUnit}
                          onChange={(e) => setVocabUnit(e.target.value)}
                          placeholder="Unit 3"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid-2">
                      <div className="field">
                        <label className="field-label">Topic (optional)</label>
                        <input
                          className="input"
                          value={vocabTopic}
                          onChange={(e) => setVocabTopic(e.target.value)}
                          placeholder="Travel and Transport"
                        />
                      </div>
                      <div className="field">
                        <label className="field-label">Subtopic (optional)</label>
                        <input
                          className="input"
                          value={vocabSubtopic}
                          onChange={(e) => setVocabSubtopic(e.target.value)}
                          placeholder="Air & Rail"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="field">
                <label className="field-label">Notes (included in AI Pack instructions)</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Unit coverage, special layout notes, or extraction reminders..."
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn"
                onClick={() => setShowNewModal(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-accent"
                disabled={creating || !name.trim()}
              >
                {creating ? "Creating..." : "Create Project"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
