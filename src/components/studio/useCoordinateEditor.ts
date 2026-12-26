"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  addPinAt,
  addZoneAt,
  collectImageQuestions,
  updateImageQuestion,
  type ImageQuestion,
  type ImageQuestionEntry,
} from "@/lib/examEdit";
import { validateExamQuestions } from "@/lib/examValidate";
import {
  loadExamFile,
  loadExamFiles,
  saveExamFile,
  type ExamFileSummary,
} from "@/lib/studioClient";
import type { ColorZoneKind, ExamData, LevelId } from "@/types/exam";

/** Result of a save attempt, so the confirm modal can show feedback. */
export type CoordinateSaveOutcome = { ok: true } | { ok: false; error: string };

/** State and actions behind the Teacher Studio coordinate editor. */
export function useCoordinateEditor() {
  const router = useRouter();
  const [examList, setExamList] = useState<ExamFileSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [selectedFile, setSelectedFile] = useState("");
  const [exam, setExam] = useState<ExamData | null>(null);
  const [savedExam, setSavedExam] = useState<ExamData | null>(null);
  const [loadingExam, setLoadingExam] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [activeKey, setActiveKey] = useState("");
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [newZoneKind, setNewZoneKind] = useState<ColorZoneKind>("color");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [actionError, setActionError] = useState("");
  // Guards against a slower response from an earlier file selection landing last.
  const requestRef = useRef(0);

  const loadFile = useCallback(
    async (level: LevelId, id: string) => {
      const requestId = requestRef.current + 1;
      requestRef.current = requestId;
      setSelectedFile(`${level}:${id}`);
      setLoadingExam(true);
      setLoadError("");
      setStatus("");
      setActionError("");
      setExam(null);
      setSavedExam(null);
      setSelectedMarkerId(null);

      const outcome = await loadExamFile(level, id);
      if (requestRef.current !== requestId) return;
      setLoadingExam(false);
      if (outcome.kind === "unauthorized") {
        router.replace("/studio/login");
        return;
      }
      if (outcome.kind === "error") {
        setLoadError(outcome.message);
        return;
      }
      setExam(outcome.exam);
      setSavedExam(outcome.exam);
      setActiveKey(collectImageQuestions(outcome.exam)[0]?.key ?? "");
    },
    [router],
  );

  useEffect(() => {
    let cancelled = false;
    void loadExamFiles().then((outcome) => {
      if (cancelled) return;
      if (outcome.unauthorized) {
        router.replace("/studio/login");
        return;
      }
      setListLoading(false);
      setListError(outcome.error);
      setExamList(outcome.exams);
      const first = outcome.exams[0];
      if (first) void loadFile(first.level, first.id);
    });
    return () => {
      cancelled = true;
    };
  }, [loadFile, router]);

  const entries: ImageQuestionEntry[] = exam
    ? collectImageQuestions(exam)
    : [];
  const activeEntry =
    entries.find((entry) => entry.key === activeKey) ?? entries[0] ?? null;
  const dirty =
    Boolean(exam) &&
    Boolean(savedExam) &&
    JSON.stringify(exam) !== JSON.stringify(savedExam);
  const issues = exam ? validateExamQuestions(exam) : [];

  const replaceQuestion = useCallback(
    (next: ImageQuestion) => {
      if (!activeEntry) return;
      setExam((previous) =>
        previous
          ? updateImageQuestion(previous, activeEntry.key, () => next)
          : previous,
      );
      setStatus("");
    },
    [activeEntry],
  );

  const addAt = useCallback(
    (x: number, y: number) => {
      if (!activeEntry) return;
      const question = activeEntry.question;
      if (question.type === "image_pin_matching") {
        const next = addPinAt(question, x, y);
        replaceQuestion(next);
        setSelectedMarkerId(next.targets[next.targets.length - 1]?.id ?? null);
        return;
      }
      if (question.type === "image_color_drop") {
        const next = addZoneAt(question, x, y, newZoneKind);
        replaceQuestion(next);
        setSelectedMarkerId(next.zones[next.zones.length - 1]?.id ?? null);
      }
    },
    [activeEntry, newZoneKind, replaceQuestion],
  );

  const save = useCallback(async (): Promise<CoordinateSaveOutcome> => {
    if (!exam) return { ok: false, error: "Chưa có đề nào được tải để lưu." };
    if (saving) return { ok: false, error: "Đang có một lần lưu khác chạy." };
    setSaving(true);
    setStatus("");
    setActionError("");
    const outcome = await saveExamFile(exam.level, exam.id, exam);
    setSaving(false);
    if (!outcome.ok) {
      if (outcome.unauthorized) {
        router.replace("/studio/login");
        return { ok: false, error: outcome.error };
      }
      setActionError(outcome.error);
      return { ok: false, error: outcome.error };
    }
    setExam(outcome.exam);
    setSavedExam(outcome.exam);
    setStatus("Đã lưu. Học sinh sẽ thấy toạ độ mới ở lần tải đề tiếp theo.");
    return { ok: true };
  }, [exam, saving, router]);

  const saveDraft = useCallback(async (): Promise<CoordinateSaveOutcome> => {
    if (!exam) return { ok: false, error: "Chưa có đề nào được tải để lưu." };
    if (saving) return { ok: false, error: "Đang có một lần lưu khác chạy." };
    setSaving(true);
    setStatus("");
    setActionError("");
    const draftExam: ExamData = { ...exam, status: "draft" };
    const outcome = await saveExamFile(exam.level, exam.id, draftExam);
    setSaving(false);
    if (!outcome.ok) {
      if (outcome.unauthorized) {
        router.replace("/studio/login");
        return { ok: false, error: outcome.error };
      }
      setActionError(outcome.error);
      return { ok: false, error: outcome.error };
    }
    setExam(outcome.exam);
    setSavedExam(outcome.exam);
    setStatus("Đã lưu bản nháp (draft).");
    return { ok: true };
  }, [exam, saving, router]);

  const reset = useCallback(() => {
    if (!savedExam) return;
    setExam(savedExam);
    setSelectedMarkerId(null);
    setActionError("");
    setStatus("Đã hoàn tác về bản lưu gần nhất.");
  }, [savedExam]);

  const copyJson = useCallback(async () => {
    if (!exam) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(exam, null, 2));
      setActionError("");
      setStatus("Đã sao chép JSON của đề vào clipboard.");
    } catch {
      setActionError("Không sao chép được vào clipboard.");
    }
  }, [exam]);

  return {
    examList,
    listLoading,
    listError,
    selectedFile,
    loadFile: (level: LevelId, id: string) => void loadFile(level, id),
    loadingExam,
    loadError,
    exam,
    entries,
    activeEntry,
    selectQuestion: (key: string) => {
      setActiveKey(key);
      setSelectedMarkerId(null);
      setStatus("");
    },
    selectedMarkerId,
    selectMarker: setSelectedMarkerId,
    newZoneKind,
    setNewZoneKind,
    dirty,
    issues,
    saving,
    status,
    actionError,
    replaceQuestion,
    addAt,
    save,
    saveDraft,
    reset,
    copyJson: () => void copyJson(),
  };
}
