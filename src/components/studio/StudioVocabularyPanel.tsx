"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import StudioVocabularyQuickImport from "@/components/studio/StudioVocabularyQuickImport";
import SlideButton from "@/components/ui/SlideButton";
import SlidingTabs from "@/components/ui/SlidingTabs";
import {
  swissFocusRing,
  swissInputClass,
  swissLabelClass,
  swissMonoClass,
  swissPanelClass,
  swissSubPanelClass,
  swissTagAccentClass,
  swissTagMutedClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import { getMediaUrl } from "@/lib/media";
import type {
  VocabularyEntryWithSets,
  VocabularySetDetail,
  VocabularySetStatus,
  VocabularySetSummary,
} from "@/lib/vocab/types";
import type {
  CertificateLevelId,
  ExamCategory,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

interface StudioVocabularyPanelProps {
  category: ExamCategory;
  certificateLevel: CertificateLevelId;
  grade: SchoolGrade;
  semester: SchoolSemester;
}

type SubView = "sets" | "entries";

export default function StudioVocabularyPanel({
  category,
  certificateLevel,
  grade,
  semester,
}: StudioVocabularyPanelProps) {
  const [subView, setSubView] = useState<SubView>("sets");
  const [sets, setSets] = useState<VocabularySetSummary[]>([]);
  const [entries, setEntries] = useState<VocabularyEntryWithSets[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Set detail / preview
  const [activeSetDetail, setActiveSetDetail] =
    useState<VocabularySetDetail | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  // Set create/edit form & Quick Import
  const [showQuickImport, setShowQuickImport] = useState(false);
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [showSetForm, setShowSetForm] = useState(false);
  const [setTitle, setSetTitle] = useState("");
  const [setDescription, setSetDescription] = useState("");
  const [setTopic, setSetTopic] = useState("");
  const [setSubtopic, setSetSubtopic] = useState("");
  const [setCurriculum, setSetCurriculum] = useState("");
  const [setUnit, setSetUnit] = useState("");

  // Entry filters & create/edit form
  const [entrySearch, setEntrySearch] = useState("");
  const [scopeOnlyEntries, setScopeOnlyEntries] = useState(false);
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [missingOnly, setMissingOnly] = useState(false);
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [eWord, setEWord] = useState("");
  const [eMeaningVi, setEMeaningVi] = useState("");
  const [ePos, setEPos] = useState("");
  const [eIpa, setEIpa] = useState("");
  const [eDefEn, setEDefEn] = useState("");
  const [eExample, setEExample] = useState("");
  const [eAlts, setEAlts] = useState("");
  const [eAudio, setEAudio] = useState("");
  const [eImage, setEImage] = useState("");
  const [eSource, setESource] = useState("");
  const [allowDistinctSense, setAllowDistinctSense] = useState(false);

  // Bulk selection
  const [selectedSetIds, setSelectedSetIds] = useState<string[]>([]);
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [bulkTargetSetId, setBulkTargetSetId] = useState("");
  const [bulkTopic, setBulkTopic] = useState("");
  const [bulkUnit, setBulkUnit] = useState("");

  const scopeQuery = useMemo(() => {
    const params = new URLSearchParams();
    params.set("category", category);
    if (category === "certificate") {
      params.set("level", certificateLevel);
    } else {
      params.set("grade", String(grade));
      params.set("semester", String(semester));
    }
    return params.toString();
  }, [category, certificateLevel, grade, semester]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const entryParams = new URLSearchParams();
      if (scopeOnlyEntries) {
        entryParams.set("category", category);
        if (category === "certificate") {
          entryParams.set("level", certificateLevel);
        } else {
          entryParams.set("grade", String(grade));
          entryParams.set("semester", String(semester));
        }
      }
      if (entrySearch.trim()) entryParams.set("q", entrySearch.trim());
      if (duplicatesOnly) entryParams.set("duplicatesOnly", "1");
      if (missingOnly) entryParams.set("missingOptionalOnly", "1");

      const [setsRes, entriesRes] = await Promise.all([
        fetch(`/api/studio/vocabulary/sets?${scopeQuery}`, {
          cache: "no-store",
        }),
        fetch(`/api/studio/vocabulary/entries?${entryParams.toString()}`, {
          cache: "no-store",
        }),
      ]);

      const setsJson = (await setsRes.json().catch(() => null)) as {
        ok?: boolean;
        sets?: VocabularySetSummary[];
        error?: string;
      } | null;
      const entriesJson = (await entriesRes.json().catch(() => null)) as {
        ok?: boolean;
        entries?: VocabularyEntryWithSets[];
        error?: string;
      } | null;

      if (!setsRes.ok || !setsJson?.ok) {
        setError(setsJson?.error ?? "Không tải được danh sách bộ từ vựng.");
        setSets([]);
      } else {
        setSets(setsJson.sets ?? []);
      }

      if (entriesRes.ok && entriesJson?.ok) {
        setEntries(entriesJson.entries ?? []);
      }
    } catch {
      setError("Mất kết nối khi tải Vocabulary Bank.");
    } finally {
      setLoading(false);
    }
  }, [
    scopeQuery,
    scopeOnlyEntries,
    category,
    certificateLevel,
    grade,
    semester,
    entrySearch,
    duplicatesOnly,
    missingOnly,
  ]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void loadData();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [loadData]);

  const refreshSetDetail = useCallback(async (setId: string) => {
    const res = await fetch(`/api/studio/vocabulary/sets/${encodeURIComponent(setId)}`, {
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      set?: VocabularySetDetail;
      error?: string;
    } | null;
    if (res.ok && json?.ok && json.set) {
      setActiveSetDetail(json.set);
    }
  }, []);

  function openCreateSet() {
    setEditingSetId(null);
    setSetTitle("");
    setSetDescription("");
    setSetTopic("");
    setSetSubtopic("");
    setSetCurriculum(category === "school" ? "Global Success" : "");
    setSetUnit("");
    setShowSetForm(true);
    setNotice("");
  }

  function openEditSet(s: VocabularySetSummary) {
    setEditingSetId(s.id);
    setSetTitle(s.title);
    setSetDescription(s.description ?? "");
    setSetTopic(s.topic ?? "");
    setSetSubtopic(s.subtopic ?? "");
    setSetCurriculum(s.curriculum ?? "");
    setSetUnit(s.unit ?? "");
    setShowSetForm(true);
    setNotice("");
  }

  async function handleSaveSet(e: React.FormEvent) {
    e.preventDefault();
    if (!setTitle.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        title: setTitle.trim(),
        description: setDescription.trim() || null,
        category,
        certificateLevel: category === "certificate" ? certificateLevel : null,
        topic: setTopic.trim() || null,
        subtopic: category === "certificate" ? setSubtopic.trim() || null : null,
        grade: category === "school" ? grade : null,
        curriculum: category === "school" ? setCurriculum.trim() || null : null,
        semester: category === "school" ? semester : null,
        unit: category === "school" ? setUnit.trim() || null : null,
      };
      const url = editingSetId
        ? `/api/studio/vocabulary/sets/${encodeURIComponent(editingSetId)}`
        : "/api/studio/vocabulary/sets";
      const res = await fetch(url, {
        method: editingSetId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error ?? "Không thể lưu bộ từ vựng.");
        return;
      }
      setShowSetForm(false);
      setNotice(editingSetId ? "Đã cập nhật bộ từ vựng." : "Đã tạo bộ từ vựng nháp (Draft).");
      await loadData();
      if (editingSetId && activeSetDetail?.id === editingSetId) {
        await refreshSetDetail(editingSetId);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSetStatus(s: VocabularySetSummary) {
    const nextStatus: VocabularySetStatus =
      s.status === "published" ? "draft" : "published";
    if (
      nextStatus === "draft" &&
      !window.confirm(`Gỡ xuất bản bộ "${s.title}"? Các từ vựng gốc vẫn được giữ nguyên.`)
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/studio/vocabulary/sets/${encodeURIComponent(s.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error ?? "Không thể cập nhật trạng thái xuất bản.");
        return;
      }
      setNotice(
        nextStatus === "published"
          ? `Đã xuất bản bộ "${s.title}" lên HUB.`
          : `Đã chuyển "${s.title}" về trạng thái nháp.`,
      );
      await loadData();
      if (activeSetDetail?.id === s.id) await refreshSetDetail(s.id);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSet(s: VocabularySetSummary) {
    if (
      !window.confirm(
        `Xóa bộ "${s.title}"? Hành động này chỉ xóa bộ từ và liên kết, không xóa các từ vựng gốc trong kho.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/studio/vocabulary/sets/${encodeURIComponent(s.id)}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        setError("Không thể xóa bộ từ vựng.");
        return;
      }
      if (activeSetDetail?.id === s.id) setActiveSetDetail(null);
      setNotice(`Đã xóa bộ "${s.title}".`);
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkSetsUpdate(patch: {
    status?: VocabularySetStatus;
    topic?: string;
    unit?: string;
  }) {
    if (selectedSetIds.length === 0) return;
    if (
      patch.status === "draft" &&
      !window.confirm(`Gỡ xuất bản ${selectedSetIds.length} bộ từ đã chọn?`)
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/studio/vocabulary/sets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setIds: selectedSetIds, ...patch }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        updatedCount?: number;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error ?? "Thao tác hàng loạt thất bại.");
        return;
      }
      setSelectedSetIds([]);
      setBulkTopic("");
      setBulkUnit("");
      setNotice(`Đã cập nhật ${json.updatedCount ?? 0} bộ từ vựng.`);
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  function openCreateEntry() {
    setEditingEntryId(null);
    setEWord("");
    setEMeaningVi("");
    setEPos("");
    setEIpa("");
    setEDefEn("");
    setEExample("");
    setEAlts("");
    setEAudio("");
    setEImage("");
    setESource("");
    setAllowDistinctSense(false);
    setShowEntryForm(true);
    setNotice("");
  }

  function openEditEntry(e: VocabularyEntryWithSets) {
    setEditingEntryId(e.id);
    setEWord(e.word);
    setEMeaningVi(e.meaningVi);
    setEPos(e.partOfSpeech ?? "");
    setEIpa(e.ipa ?? "");
    setEDefEn(e.definitionEn ?? "");
    setEExample(e.exampleSentence ?? "");
    setEAlts(e.acceptedAlternatives.join(", "));
    setEAudio(e.audioPath ?? "");
    setEImage(e.imagePath ?? "");
    setESource(e.sourceInfo ?? "");
    setAllowDistinctSense(false);
    setShowEntryForm(true);
    setNotice("");
  }

  async function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!eWord.trim() || !eMeaningVi.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        word: eWord.trim(),
        meaningVi: eMeaningVi.trim(),
        partOfSpeech: ePos.trim() || null,
        ipa: eIpa.trim() || null,
        definitionEn: eDefEn.trim() || null,
        exampleSentence: eExample.trim() || null,
        acceptedAlternatives: eAlts
          .split(/[,\n;]/)
          .map((s) => s.trim())
          .filter(Boolean),
        audioPath: eAudio.trim() || null,
        imagePath: eImage.trim() || null,
        sourceInfo: eSource.trim() || null,
        allowDistinctSense,
        ...(activeSetDetail && !editingEntryId
          ? { attachSetId: activeSetDetail.id }
          : {}),
      };
      const url = editingEntryId
        ? `/api/studio/vocabulary/entries/${encodeURIComponent(editingEntryId)}`
        : "/api/studio/vocabulary/entries";
      const res = await fetch(url, {
        method: editingEntryId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error ?? "Không thể lưu từ vựng.");
        return;
      }
      setShowEntryForm(false);
      setNotice(editingEntryId ? "Đã cập nhật từ vựng." : "Đã thêm từ vựng vào kho.");
      await loadData();
      if (activeSetDetail) await refreshSetDetail(activeSetDetail.id);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteEntry(entry: VocabularyEntryWithSets) {
    if (
      !window.confirm(
        `Xóa vĩnh viễn từ "${entry.word}" (${entry.meaningVi}) khỏi kho? Hệ thống sẽ chặn nếu từ đang thuộc bộ từ vựng.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/studio/vocabulary/entries/${encodeURIComponent(entry.id)}`,
        { method: "DELETE" },
      );
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error ?? "Không thể xóa từ vựng.");
        return;
      }
      setNotice(`Đã xóa "${entry.word}".`);
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkAttachToSet(setId: string, entryIds: string[]) {
    if (!setId || entryIds.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/studio/vocabulary/sets/${encodeURIComponent(setId)}/items`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entryIds }),
        },
      );
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        addedCount?: number;
        error?: string;
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error ?? "Không thể thêm từ vào bộ.");
        return;
      }
      setSelectedEntryIds([]);
      setNotice(`Đã thêm ${json.addedCount ?? 0} từ vào bộ.`);
      await loadData();
      if (activeSetDetail?.id === setId) await refreshSetDetail(setId);
    } finally {
      setBusy(false);
    }
  }

  async function handleDetachFromSet(setId: string, entryIds: string[]) {
    if (!setId || entryIds.length === 0) return;
    if (
      !window.confirm(
        `Gỡ ${entryIds.length} từ khỏi bộ này? Các từ gốc vẫn được giữ trong Kho từ vựng và các bộ khác.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/studio/vocabulary/sets/${encodeURIComponent(setId)}/items`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entryIds }),
        },
      );
      if (!res.ok) {
        setError("Không thể gỡ từ khỏi bộ.");
        return;
      }
      setNotice(`Đã gỡ ${entryIds.length} từ khỏi bộ.`);
      await loadData();
      if (activeSetDetail?.id === setId) await refreshSetDetail(setId);
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveInSet(index: number, delta: -1 | 1) {
    if (!activeSetDetail) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= activeSetDetail.entries.length) return;
    const nextList = [...activeSetDetail.entries];
    [nextList[index], nextList[targetIdx]] = [nextList[targetIdx], nextList[index]];
    setActiveSetDetail({ ...activeSetDetail, entries: nextList });
    await fetch(
      `/api/studio/vocabulary/sets/${encodeURIComponent(activeSetDetail.id)}/items`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedEntryIds: nextList.map((e) => e.id) }),
      },
    );
  }

  // Inline live duplicate check while typing a new entry.
  const liveWordMatches = useMemo(() => {
    const q = eWord.trim().toLowerCase();
    if (!q || editingEntryId) return [];
    return entries.filter((e) => e.wordNormalized === q);
  }, [eWord, entries, editingEntryId]);

  const missingFieldSummary = (list: string[]) =>
    list.length > 0 ? `Thiếu: ${list.join(", ")}` : "Đủ thông tin";

  // Auto-inherit curriculum from existing sets in the selected school scope, defaulting to Global Success.
  const inheritedCurriculum = useMemo(() => {
    if (category !== "school") return "";
    const existingCurriculum = sets.find((s) => s.curriculum?.trim())?.curriculum?.trim();
    return existingCurriculum || "Global Success";
  }, [category, sets]);

  return (
    <section className="space-y-4">
      <div className={`${swissPanelClass} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div className="space-y-1">
          <h2 className={`${swissMonoClass} text-xs font-semibold tracking-[0.16em] text-hub-accent`}>
            VOCABULARY BANK · QUẢN LÝ TỪ VỰNG
          </h2>
          <p className="text-xs text-hub-muted">
            Quản lý thống nhất cho cả Chứng chỉ và Ôn thi ở trường. Chỉ từ vựng trong bộ đã xuất bản (Published) mới hiển thị trên HUB.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SlidingTabs
            items={[
              { id: "sets" as SubView, label: `Bộ từ (${sets.length})` },
              { id: "entries" as SubView, label: `Kho từ (${entries.length})` },
            ]}
            value={subView}
            onChange={setSubView}
            ariaLabel="Khu vực Vocabulary Bank"
            role="toggle"
            size="sm"
            bleed={false}
          />
          <SlideButton
            variant="primary"
            size="sm"
            arrow="none"
            onClick={() => {
              setShowQuickImport((v) => !v);
              setShowSetForm(false);
              setShowEntryForm(false);
              setNotice("");
            }}
          >
            {showQuickImport ? "Đóng Nhập nhanh" : "⚡ Nhập nhanh"}
          </SlideButton>
          <SlideButton variant="secondary" size="sm" arrow="none" onClick={openCreateSet}>
            + Tạo bộ từ
          </SlideButton>
          <SlideButton variant="secondary" size="sm" arrow="none" onClick={openCreateEntry}>
            + Thêm từ
          </SlideButton>
        </div>
      </div>

      {error && (
        <p role="alert" className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          {notice}
        </p>
      )}

      {showQuickImport && (
        <StudioVocabularyQuickImport
          category={category}
          certificateLevel={certificateLevel}
          grade={grade}
          semester={semester}
          defaultCurriculum={inheritedCurriculum}
          onClose={() => setShowQuickImport(false)}
          onImported={async (msg) => {
            setShowQuickImport(false);
            setNotice(msg);
            await loadData();
          }}
        />
      )}

      {showSetForm && (
        <form onSubmit={(e) => void handleSaveSet(e)} className={`${swissPanelClass} space-y-3 p-4`}>
          <p className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.14em] text-hub-text`}>
            {editingSetId ? "Chỉnh sửa bộ từ vựng" : "Tạo bộ từ vựng mới (Draft)"}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className={swissLabelClass}>Tên bộ từ *</label>
              <input
                required
                className={swissInputClass}
                value={setTitle}
                onChange={(e) => setSetTitle(e.target.value)}
                placeholder={category === "school" ? "VD: Unit 3 - Teenagers" : "VD: Public Transport"}
              />
            </div>
            {category === "certificate" ? (
              <div className="space-y-1">
                <label className={swissLabelClass}>Chủ đề (Topic)</label>
                <input
                  className={swissInputClass}
                  value={setTopic}
                  onChange={(e) => setSetTopic(e.target.value)}
                  placeholder="VD: Travel and Transport"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className={swissLabelClass}>Giáo trình (Curriculum)</label>
                <input
                  className={swissInputClass}
                  value={setCurriculum}
                  onChange={(e) => setSetCurriculum(e.target.value)}
                  placeholder="VD: Global Success"
                />
              </div>
            )}
            {category === "certificate" ? (
              <div className="space-y-1">
                <label className={swissLabelClass}>Chủ đề con (Subtopic)</label>
                <input
                  className={swissInputClass}
                  value={setSubtopic}
                  onChange={(e) => setSetSubtopic(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className={swissLabelClass}>Bài học (Unit)</label>
                <input
                  className={swissInputClass}
                  value={setUnit}
                  onChange={(e) => setSetUnit(e.target.value)}
                  placeholder="VD: Unit 3"
                />
              </div>
            )}
            <div className="space-y-1">
              <label className={swissLabelClass}>Mô tả ngắn</label>
              <input
                className={swissInputClass}
                value={setDescription}
                onChange={(e) => setSetDescription(e.target.value)}
              />
            </div>
          </div>
          <div className="flex gap-2">
            <SlideButton type="submit" variant="primary" size="sm" arrow="none" disabled={busy}>
              Lưu bộ từ
            </SlideButton>
            <SlideButton type="button" variant="secondary" size="sm" arrow="none" onClick={() => setShowSetForm(false)}>
              Hủy
            </SlideButton>
          </div>
        </form>
      )}

      {showEntryForm && (
        <form onSubmit={(e) => void handleSaveEntry(e)} className={`${swissPanelClass} space-y-3 p-4`}>
          <p className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.14em] text-hub-text`}>
            {editingEntryId ? "Chỉnh sửa mục từ" : "Thêm mục từ mới"}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <label className={swissLabelClass}>Từ / Cụm từ *</label>
              <input required className={swissInputClass} value={eWord} onChange={(e) => setEWord(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className={swissLabelClass}>Nghĩa tiếng Việt *</label>
              <input required className={swissInputClass} value={eMeaningVi} onChange={(e) => setEMeaningVi(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className={swissLabelClass}>Từ loại (tùy chọn)</label>
              <input className={swissInputClass} value={ePos} onChange={(e) => setEPos(e.target.value)} placeholder="noun / verb / phrasal verb" />
            </div>
            <div className="space-y-1">
              <label className={swissLabelClass}>IPA (tùy chọn)</label>
              <input className={swissInputClass} value={eIpa} onChange={(e) => setEIpa(e.target.value)} placeholder="/bʊk/" />
            </div>
            <div className="space-y-1">
              <label className={swissLabelClass}>Đáp án gõ thay thế (phân tách dấu phẩy)</label>
              <input className={swissInputClass} value={eAlts} onChange={(e) => setEAlts(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className={swissLabelClass}>Nguồn (tùy chọn)</label>
              <input className={swissInputClass} value={eSource} onChange={(e) => setESource(e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2 lg:col-span-3">
              <label className={swissLabelClass}>Định nghĩa tiếng Anh (tùy chọn)</label>
              <input className={swissInputClass} value={eDefEn} onChange={(e) => setEDefEn(e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2 lg:col-span-3">
              <label className={swissLabelClass}>Câu ví dụ (tùy chọn)</label>
              <input className={swissInputClass} value={eExample} onChange={(e) => setEExample(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className={swissLabelClass}>Audio R2 / URL (tùy chọn)</label>
              <input className={swissInputClass} value={eAudio} onChange={(e) => setEAudio(e.target.value)} placeholder="vocab/pet/audio/word.mp3" />
            </div>
            <div className="space-y-1">
              <label className={swissLabelClass}>Hình ảnh R2 / URL (tùy chọn)</label>
              <input className={swissInputClass} value={eImage} onChange={(e) => setEImage(e.target.value)} />
            </div>
          </div>

          {liveWordMatches.length > 0 && (
            <div className="space-y-1.5 border border-amber-400/50 bg-amber-400/10 p-3 text-xs text-amber-200">
              <p className="font-semibold">
                Cảnh báo trùng từ: đã có {liveWordMatches.length} mục từ &quot;{eWord.trim()}&quot; trong kho:
              </p>
              <ul className="list-disc pl-4">
                {liveWordMatches.map((m) => (
                  <li key={m.id}>
                    {m.word} {m.partOfSpeech ? `(${m.partOfSpeech})` : ""} — {m.meaningVi}
                  </li>
                ))}
              </ul>
              <label className="mt-1 inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={allowDistinctSense}
                  onChange={(e) => setAllowDistinctSense(e.target.checked)}
                />
                Cho phép tạo nghĩa khác (tách biệt với mục đã có)
              </label>
            </div>
          )}

          <div className="flex gap-2">
            <SlideButton type="submit" variant="primary" size="sm" arrow="none" disabled={busy}>
              Lưu từ vựng
            </SlideButton>
            <SlideButton type="button" variant="secondary" size="sm" arrow="none" onClick={() => setShowEntryForm(false)}>
              Hủy
            </SlideButton>
          </div>
        </form>
      )}

      {loading ? (
        <p className={`${swissMonoClass} py-8 text-center text-xs text-hub-muted`}>
          Đang tải Vocabulary Bank...
        </p>
      ) : subView === "sets" ? (
        <div className="space-y-4">
          {selectedSetIds.length > 0 && (
            <div className={`${swissSubPanelClass} flex flex-wrap items-center gap-2`}>
              <span className="font-mono text-xs text-hub-text">
                Đã chọn {selectedSetIds.length} bộ:
              </span>
              <SlideButton size="sm" variant="primary" arrow="none" onClick={() => void handleBulkSetsUpdate({ status: "published" })}>
                Xuất bản
              </SlideButton>
              <SlideButton size="sm" variant="secondary" arrow="none" onClick={() => void handleBulkSetsUpdate({ status: "draft" })}>
                Gỡ xuất bản
              </SlideButton>
              {category === "certificate" ? (
                <div className="flex items-center gap-1">
                  <input
                    className={`${swissInputClass} !min-h-[32px] w-40 text-xs`}
                    placeholder="Gán Topic..."
                    value={bulkTopic}
                    onChange={(e) => setBulkTopic(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => bulkTopic.trim() && void handleBulkSetsUpdate({ topic: bulkTopic.trim() })}
                    className={`h-8 border border-hub-border px-2.5 font-mono text-[11px] text-hub-accent hover:border-hub-accent ${swissFocusRing}`}
                  >
                    Áp dụng
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  <input
                    className={`${swissInputClass} !min-h-[32px] w-32 text-xs`}
                    placeholder="Gán Unit..."
                    value={bulkUnit}
                    onChange={(e) => setBulkUnit(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => bulkUnit.trim() && void handleBulkSetsUpdate({ unit: bulkUnit.trim() })}
                    className={`h-8 border border-hub-border px-2.5 font-mono text-[11px] text-hub-accent hover:border-hub-accent ${swissFocusRing}`}
                  >
                    Áp dụng
                  </button>
                </div>
              )}
            </div>
          )}

          {sets.length === 0 ? (
            <div className={`${swissPanelClass} space-y-3 border-dashed p-8 text-center text-sm text-hub-muted`}>
              <p>
                Chưa có bộ từ vựng nào trong phạm vi này. Nhấn &quot;⚡ Nhập nhanh&quot; để dán trực tiếp từ AI / Excel hoặc &quot;+ Tạo bộ từ&quot;.
              </p>
              <div className="flex justify-center">
                <SlideButton
                  variant="primary"
                  size="sm"
                  arrow="none"
                  onClick={() => setShowQuickImport(true)}
                >
                  ⚡ Mở Nhập nhanh (Quick Import)
                </SlideButton>
              </div>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {sets.map((s) => {
                const checked = selectedSetIds.includes(s.id);
                return (
                  <div key={s.id} className={`${swissPanelClass} flex flex-col gap-3 p-4`}>
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex min-w-0 items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedSetIds((prev) =>
                              e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id),
                            )
                          }
                          className="mt-1"
                        />
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-hub-text">{s.title}</h3>
                          <p className="mt-0.5 font-mono text-[11px] text-hub-muted">
                            {[s.curriculum, s.unit, s.topic, s.subtopic].filter(Boolean).join(" · ") || "Chưa phân nhóm"} · {s.entryCount} từ
                          </p>
                        </div>
                      </label>
                      <span className={s.status === "published" ? swissTagAccentClass : swissTagMutedClass}>
                        {s.status === "published" ? "Published" : "Draft"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewMode(false);
                          void refreshSetDetail(s.id);
                        }}
                        className={`h-7 border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-text hover:border-hub-accent ${swissFocusRing}`}
                      >
                        Quản lý từ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewMode(true);
                          void refreshSetDetail(s.id);
                        }}
                        className={`h-7 border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-muted hover:border-hub-muted hover:text-hub-text ${swissFocusRing}`}
                      >
                        Xem trước
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleSetStatus(s)}
                        className={`h-7 border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-accent hover:border-hub-accent ${swissFocusRing}`}
                      >
                        {s.status === "published" ? "Gỡ xuất bản" : "Xuất bản"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditSet(s)}
                        className={`h-7 border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-muted hover:text-hub-text ${swissFocusRing}`}
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSet(s)}
                        className={`h-7 border border-rose-500/40 bg-rose-500/10 px-2.5 font-mono text-[11px] text-rose-300 hover:border-rose-400 ${swissFocusRing}`}
                      >
                        Xóa bộ
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeSetDetail && (
            <div className={`${swissPanelClass} space-y-3 p-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hub-border pb-3">
                <div>
                  <p className={`${swissMonoClass} text-[10px] text-hub-accent`}>
                    {previewMode ? "XEM TRƯỚC HIỂN THỊ HỌC SINH" : "DANH SÁCH TỪ TRONG BỘ"}
                  </p>
                  <h3 className="text-base font-semibold text-hub-text">
                    {activeSetDetail.title} ({activeSetDetail.entries.length} từ)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSetDetail(null)}
                  className={`h-7 border border-hub-border px-2.5 font-mono text-[11px] text-hub-muted hover:text-hub-text ${swissFocusRing}`}
                >
                  Đóng
                </button>
              </div>

              {activeSetDetail.entries.length === 0 ? (
                <p className="text-xs text-hub-muted">Bộ từ này chưa có từ nào.</p>
              ) : (
                <ul className="divide-y divide-hub-border">
                  {activeSetDetail.entries.map((entry, idx) => (
                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="font-semibold text-hub-text">{entry.word}</span>
                          {entry.partOfSpeech && (
                            <span className="font-mono text-[10px] text-hub-muted uppercase">{entry.partOfSpeech}</span>
                          )}
                          {entry.ipa && <span className="font-mono text-xs text-hub-muted">{entry.ipa}</span>}
                          <span className="text-hub-accent">{entry.meaningVi}</span>
                        </div>
                        {(entry.definitionEn || entry.exampleSentence) && (
                          <p className="mt-0.5 text-xs text-hub-muted">
                            {entry.definitionEn}
                            {entry.definitionEn && entry.exampleSentence ? " · " : ""}
                            {entry.exampleSentence && <span className="italic">&quot;{entry.exampleSentence}&quot;</span>}
                          </p>
                        )}
                      </div>
                      {!previewMode && (
                        <div className="flex items-center gap-1">
                          {entry.audioPath && (
                            <button
                              type="button"
                              onClick={() => {
                                const url = getMediaUrl(entry.audioPath ?? undefined);
                                if (url) void new Audio(url).play();
                              }}
                              className="h-7 border border-hub-border px-2 font-mono text-[10px] text-hub-muted hover:text-hub-text"
                            >
                              Audio
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void handleMoveInSet(idx, -1)}
                            className="h-7 border border-hub-border px-2 font-mono text-[11px] disabled:opacity-40"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            disabled={idx === activeSetDetail.entries.length - 1}
                            onClick={() => void handleMoveInSet(idx, 1)}
                            className="h-7 border border-hub-border px-2 font-mono text-[11px] disabled:opacity-40"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDetachFromSet(activeSetDetail.id, [entry.id])}
                            className="h-7 border border-rose-500/40 px-2 font-mono text-[10px] text-rose-300"
                          >
                            Gỡ
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className={`${swissPanelClass} flex flex-wrap items-center gap-2 p-3`}>
            <input
              type="search"
              className={`${swissInputClass} !min-h-[34px] max-w-xs text-xs`}
              placeholder="Tìm từ tiếng Anh / nghĩa tiếng Việt..."
              value={entrySearch}
              onChange={(e) => setEntrySearch(e.target.value)}
            />
            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-hub-muted">
              <input type="checkbox" checked={scopeOnlyEntries} onChange={(e) => setScopeOnlyEntries(e.target.checked)} />
              Chỉ phạm vi đang chọn
            </label>
            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-hub-muted">
              <input type="checkbox" checked={duplicatesOnly} onChange={(e) => setDuplicatesOnly(e.target.checked)} />
              Trùng chính tả
            </label>
            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-hub-muted">
              <input type="checkbox" checked={missingOnly} onChange={(e) => setMissingOnly(e.target.checked)} />
              Thiếu trường phụ
            </label>
          </div>

          {selectedEntryIds.length > 0 && (
            <div className={`${swissSubPanelClass} flex flex-wrap items-center gap-2`}>
              <span className="font-mono text-xs text-hub-text">
                Đã chọn {selectedEntryIds.length} từ:
              </span>
              <select
                value={bulkTargetSetId}
                onChange={(e) => setBulkTargetSetId(e.target.value)}
                className="h-8 border border-hub-border bg-hub-bg px-2 font-mono text-xs text-hub-text"
              >
                <option value="">-- Chọn bộ từ đích --</option>
                {sets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <SlideButton
                size="sm"
                variant="primary"
                arrow="none"
                disabled={!bulkTargetSetId}
                onClick={() => void handleBulkAttachToSet(bulkTargetSetId, selectedEntryIds)}
              >
                Thêm vào bộ
              </SlideButton>
              {activeSetDetail && (
                <SlideButton
                  size="sm"
                  variant="danger"
                  arrow="none"
                  onClick={() => void handleDetachFromSet(activeSetDetail.id, selectedEntryIds)}
                >
                  Gỡ khỏi {activeSetDetail.title}
                </SlideButton>
              )}
            </div>
          )}

          {entries.length === 0 ? (
            <div className={`${swissPanelClass} border-dashed p-8 text-center text-sm text-hub-muted`}>
              Chưa có mục từ nào khớp bộ lọc.
            </div>
          ) : (
            <div className={`${swissPanelClass} overflow-x-auto`}>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-hub-border font-mono text-[10px] tracking-[0.12em] text-hub-muted uppercase">
                  <tr>
                    <th className="w-8 p-2.5"></th>
                    <th className="p-2.5">Từ / Nghĩa</th>
                    <th className="p-2.5">Bộ từ liên kết</th>
                    <th className="p-2.5">Ghi chú</th>
                    <th className="p-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hub-border">
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="p-2.5 align-top">
                        <input
                          type="checkbox"
                          checked={selectedEntryIds.includes(entry.id)}
                          onChange={(e) =>
                            setSelectedEntryIds((prev) =>
                              e.target.checked
                                ? [...prev, entry.id]
                                : prev.filter((id) => id !== entry.id),
                            )
                          }
                        />
                      </td>
                      <td className="p-2.5 align-top">
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="font-semibold text-hub-text">{entry.word}</span>
                          {entry.partOfSpeech && <span className="font-mono text-[10px] text-hub-muted">{entry.partOfSpeech}</span>}
                          {entry.ipa && <span className="font-mono text-[10px] text-hub-muted">{entry.ipa}</span>}
                        </div>
                        <p className="text-hub-accent">{entry.meaningVi}</p>
                      </td>
                      <td className="p-2.5 align-top">
                        <div className="flex flex-wrap gap-1">
                          {entry.sets.length === 0 ? (
                            <span className="text-hub-muted">Chưa gắn bộ</span>
                          ) : (
                            entry.sets.map((s) => (
                              <span key={s.id} className={s.status === "published" ? swissTagAccentClass : swissTagMutedClass}>
                                {s.title}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="p-2.5 align-top">
                        <div className="flex flex-wrap gap-1">
                          {entry.hasPotentialDuplicate && (
                            <span className={swissTagWarnClass}>Cùng chính tả</span>
                          )}
                          <span className="text-[11px] text-hub-muted">
                            {missingFieldSummary(entry.missingFields)}
                          </span>
                        </div>
                      </td>
                      <td className="p-2.5 text-right align-top whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => openEditEntry(entry)}
                            className="h-7 border border-hub-border px-2 font-mono text-[10px] text-hub-text hover:border-hub-accent"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteEntry(entry)}
                            className="h-7 border border-rose-500/40 px-2 font-mono text-[10px] text-rose-300 hover:border-rose-400"
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
