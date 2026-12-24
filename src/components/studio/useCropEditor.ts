"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clampCrop, normalizeCrop } from "@/lib/cropCoords";
import { validateExamQuestions } from "@/lib/examValidate";
import {
  loadExamFile,
  loadExamFiles,
  saveExamFile,
  type ExamFileSummary,
} from "@/lib/studioClient";
import type { ExamData, ImageCrop, LevelId, Question } from "@/types/exam";

/** One picture the crop tool can edit: a part image or a question image. */
export interface CropTarget {
  /** `part:<partIndex>` or `question:<partIndex>:<questionIndex>`. */
  key: string;
  scope: "part" | "question";
  label: string;
  /** Resolved path: the question's own picture, else the part picture. */
  imagePath: string;
  /** Crop shown in the editor: the question crop, else the part crop. */
  crop: ImageCrop;
  /** True when the question inherits the part crop because it has none. */
  inherited: boolean;
  /** True when the question has no `imagePath` yet; saving copies the part's. */
  needsImagePath: boolean;
}

/**
 * Lists every crop target of an exam: each part's main image and each question
 * that has a picture of its own or borrows the part picture. Crops stay in
 * percent of the ORIGINAL image, so part 1 pin targets and part 4 colour zones
 * keep their coordinates untouched.
 */
export function collectCropTargets(exam: ExamData): CropTarget[] {
  const targets: CropTarget[] = [];

  exam.parts.forEach((part, partIndex) => {
    const partPath = part.imagePath?.trim() ? part.imagePath : undefined;
    if (partPath) {
      targets.push({
        key: `part:${partIndex}`,
        scope: "part",
        label: `${part.title} · ảnh chính của phần`,
        imagePath: partPath,
        crop: normalizeCrop(part.imageCrop),
        inherited: false,
        needsImagePath: false,
      });
    }

    part.questions.forEach((question, questionIndex) => {
      const ownPath = question.imagePath?.trim() ? question.imagePath : undefined;
      const path = ownPath ?? partPath;
      if (!path) return;
      // Only a question borrowing the part picture can inherit its crop.
      const inheritedCrop = ownPath ? undefined : part.imageCrop;
      targets.push({
        key: `question:${partIndex}:${questionIndex}`,
        scope: "question",
        label: `${part.title} · câu ${question.number}`,
        imagePath: path,
        crop: normalizeCrop(question.imageCrop ?? inheritedCrop),
        inherited: !question.imageCrop && Boolean(inheritedCrop),
        needsImagePath: !ownPath,
      });
    });
  });

  return targets;
}

/** Adds the crop, and the part picture path when the question has none. */
function withQuestionCrop(
  question: Question,
  partImagePath: string | undefined,
  crop: ImageCrop,
): Question {
  return {
    ...question,
    imagePath: question.imagePath ?? partImagePath,
    imageCrop: crop,
  };
}

/**
 * Immutably writes one crop target: `part.imageCrop` for a part image, or
 * `question.imageCrop` plus a guaranteed `question.imagePath` for a question.
 * Only the crop keys change, so pins, zones and answers are never affected.
 */
export function applyCropTarget(
  exam: ExamData,
  key: string,
  crop: ImageCrop,
): ExamData {
  const [scope, partRaw, questionRaw] = key.split(":");
  const partIndex = Number(partRaw);
  const questionIndex = Number(questionRaw);
  // Stored crops must stay storable-safe: the catalog build throws otherwise.
  const next = clampCrop(crop);

  return {
    ...exam,
    parts: exam.parts.map((part, index) => {
      if (index !== partIndex) return part;
      if (scope === "part") return { ...part, imageCrop: next };
      if (scope !== "question") return part;

      return {
        ...part,
        questions: part.questions.map((question, qIndex) =>
          qIndex === questionIndex
            ? withQuestionCrop(question, part.imagePath, next)
            : question,
        ),
      };
    }),
  };
}

const SAVE_STATUS =
  "Đã lưu. Học sinh sẽ thấy vùng cắt mới ở lần tải đề tiếp theo.";
const REVERT_STATUS = "Đã quay lại phiên bản đã lưu.";
const COPY_STATUS = "Đã sao chép JSON của đề vào bộ nhớ tạm.";
const COPY_ERROR = "Không thể sao chép vào bộ nhớ tạm.";

/**
 * State and actions behind the Teacher Studio crop tool. Loading and saving go
 * through the same `/api/studio/exams` routes as the coordinate editor, so a
 * save upserts the Supabase `exam_overrides` row and revalidates the exam tag.
 */
export function useCropEditor() {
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
      setActiveKey("");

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
      setActiveKey(collectCropTargets(outcome.exam)[0]?.key ?? "");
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

  const targets = useMemo(() => (exam ? collectCropTargets(exam) : []), [exam]);
  const activeTarget =
    targets.find((target) => target.key === activeKey) ?? targets[0] ?? null;
  const dirty =
    Boolean(exam) &&
    Boolean(savedExam) &&
    JSON.stringify(exam) !== JSON.stringify(savedExam);
  const issues = exam ? validateExamQuestions(exam) : [];

  const updateCrop = useCallback((key: string, crop: ImageCrop) => {
    setExam((previous) =>
      previous ? applyCropTarget(previous, key, crop) : previous,
    );
    setStatus("");
  }, []);

  const save = useCallback(async () => {
    if (!exam || saving) return;
    setSaving(true);
    setStatus("");
    setActionError("");
    const outcome = await saveExamFile(exam.level, exam.id, exam);
    setSaving(false);
    if (!outcome.ok) {
      if (outcome.unauthorized) {
        router.replace("/studio/login");
        return;
      }
      setActionError(outcome.error);
      return;
    }
    setExam(outcome.exam);
    setSavedExam(outcome.exam);
    setStatus(SAVE_STATUS);
  }, [exam, saving, router]);

  const reset = useCallback(() => {
    if (!savedExam) return;
    setExam(savedExam);
    setActionError("");
    setStatus(REVERT_STATUS);
  }, [savedExam]);

  const copyJson = useCallback(async () => {
    if (!exam) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(exam, null, 2));
      setActionError("");
      setStatus(COPY_STATUS);
    } catch {
      setActionError(COPY_ERROR);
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
    targets,
    activeTarget,
    selectTarget: (key: string) => {
      setActiveKey(key);
      setStatus("");
    },
    dirty,
    issues,
    saving,
    status,
    actionError,
    updateCrop,
    save: () => void save(),
    reset,
    copyJson: () => void copyJson(),
  };
}
