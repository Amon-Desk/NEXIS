import {
  getSubjectiveScoringConfig,
  gradeExam,
  isIeltsExam,
  isSubjectiveQuestion,
  type GradeResult,
  type ManualGradesMap,
  type QuestionGradingStatus,
  type SubjectiveScoringConfig,
} from "@/lib/grading";
import {
  buildAnswerReview,
  type QuestionReview,
  type RankedQuestionReview,
} from "@/lib/review";
import type {
  ExamData,
  ImageSize,
  UserAnswersMap,
} from "@/types/exam";

/**
 * Minimal, self-contained question-level review item stored on `exam_results`
 * so teacher review and manual grading work permanently after the temporary
 * generated exam snapshot is disposed.
 */
export interface ResultReviewSnapshotItem {
  id: string;
  number: number;
  partId?: string;
  partTitle?: string;
  /** Traceability back to the permanent Question Bank item, if generated. */
  sourceBankId?: string;
  isCorrect: boolean;
  status: QuestionGradingStatus;
  userAnswer: string;
  correctAnswer: string;
  acceptedAnswers?: string[];
  /** Subjective/manual grading metadata (only present for manual-graded tasks). */
  isSubjective?: boolean;
  wordCount?: number;
  scoringConfig?: SubjectiveScoringConfig;
  /** Prompt & media references retained strictly for subjective grading context. */
  prompt?: string;
  instruction?: string;
  imagePaths?: string[];
  imageSize?: ImageSize;
}

export interface ResultReviewSnapshot {
  schemaVersion: 1;
  isIelts: boolean;
  objectiveScore: number;
  objectiveTotal: number;
  wrongQuestions: string;
  items: ResultReviewSnapshotItem[];
}

export function isResultReviewSnapshot(
  value: unknown,
): value is ResultReviewSnapshot {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Partial<ResultReviewSnapshot>;
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.isIelts === "boolean" &&
    typeof candidate.objectiveScore === "number" &&
    typeof candidate.objectiveTotal === "number" &&
    typeof candidate.wrongQuestions === "string" &&
    Array.isArray(candidate.items)
  );
}

/**
 * Builds the minimal `ResultReviewSnapshot` retained on `exam_results` right
 * before disposing of the temporary `generated_exam_instances` payload.
 */
export function buildResultReviewSnapshot(
  exam: ExamData,
  answers: UserAnswersMap,
): ResultReviewSnapshot {
  const grade = gradeExam(exam, answers);
  const baseReview = buildAnswerReview(exam, answers, {
    showZoneNotes: true,
    isAnonymous: false,
  });

  // Index source metadata for quick lookup without retaining full exam JSON.
  const questionMeta = new Map<
    string,
    {
      sourceBankId?: string;
      isSubjective: boolean;
      scoringConfig?: SubjectiveScoringConfig;
      prompt?: string;
      instruction?: string;
      imagePaths?: string[];
      imageSize?: ImageSize;
    }
  >();

  for (const part of exam.parts) {
    const partImages =
      part.imagePaths && part.imagePaths.length > 0
        ? part.imagePaths
        : part.imagePath
          ? [part.imagePath]
          : [];
    for (const question of part.questions) {
      const sourceBankId =
        typeof question.ui?.sourceBankId === "string"
          ? question.ui.sourceBankId
          : undefined;
      const subjective = isSubjectiveQuestion(question, part);
      const imagePaths =
        partImages.length > 0
          ? partImages
          : question.imagePath
            ? [question.imagePath]
            : [];

      questionMeta.set(question.id, {
        ...(sourceBankId ? { sourceBankId } : {}),
        isSubjective: subjective,
        ...(subjective
          ? {
              scoringConfig: getSubjectiveScoringConfig(exam, question),
              prompt: question.prompt,
              ...(part.instruction ? { instruction: part.instruction } : {}),
              ...(imagePaths.length > 0 ? { imagePaths } : {}),
              ...(part.imageSize
                ? { imageSize: part.imageSize }
                : question.imageSize
                  ? { imageSize: question.imageSize }
                  : {}),
            }
          : {}),
      });
    }
  }

  const items: ResultReviewSnapshotItem[] = baseReview.map((item) => {
    const meta = questionMeta.get(item.id);
    return {
      id: item.id,
      number: item.number,
      ...(item.partId ? { partId: item.partId } : {}),
      ...(item.partTitle ? { partTitle: item.partTitle } : {}),
      ...(meta?.sourceBankId ? { sourceBankId: meta.sourceBankId } : {}),
      isCorrect: item.isCorrect,
      status: item.status,
      userAnswer: item.userAnswer,
      correctAnswer: item.correctAnswer,
      ...(item.acceptedAnswers ? { acceptedAnswers: item.acceptedAnswers } : {}),
      ...(item.isSubjective
        ? {
            isSubjective: true,
            wordCount: item.wordCount ?? 0,
            ...(meta?.scoringConfig ? { scoringConfig: meta.scoringConfig } : {}),
            ...(meta?.prompt ? { prompt: meta.prompt } : {}),
            ...(meta?.instruction ? { instruction: meta.instruction } : {}),
            ...(meta?.imagePaths ? { imagePaths: meta.imagePaths } : {}),
            ...(meta?.imageSize ? { imageSize: meta.imageSize } : {}),
          }
        : {}),
    };
  });

  return {
    schemaVersion: 1,
    isIelts: isIeltsExam(exam),
    objectiveScore: grade.objectiveScore,
    objectiveTotal: grade.objectiveTotal,
    wrongQuestions: grade.wrongQuestions,
    items,
  };
}

/**
 * Reconstructs `QuestionReview[]` for Teacher Studio from a retained minimal
 * `ResultReviewSnapshot` merged with the latest teacher `manualGrades`.
 */
export function buildQuestionReviewFromSnapshot(
  snapshot: ResultReviewSnapshot,
  manualGrades: ManualGradesMap = {},
): QuestionReview[] {
  return snapshot.items.map((item) => {
    const manual = item.isSubjective ? manualGrades[item.id] : undefined;
    const status: QuestionGradingStatus = item.isSubjective
      ? manual && Number.isFinite(manual.score)
        ? "graded"
        : item.status === "unanswered"
          ? "unanswered"
          : "pending"
      : item.status;

    return {
      id: item.id,
      number: item.number,
      ...(item.partId ? { partId: item.partId } : {}),
      ...(item.partTitle ? { partTitle: item.partTitle } : {}),
      isCorrect: item.isCorrect,
      status,
      ...(item.isSubjective
        ? {
            isSubjective: true,
            wordCount: item.wordCount ?? 0,
            scoringFormat: item.scoringConfig?.scoringFormat,
            maxManualScore: item.scoringConfig?.max,
            ...(manual ? { manualGrade: manual } : {}),
          }
        : {}),
      userAnswer: item.userAnswer,
      correctAnswer: item.correctAnswer,
      ...(item.acceptedAnswers ? { acceptedAnswers: item.acceptedAnswers } : {}),
    };
  });
}

/**
 * Builds policy-filtered `RankedQuestionReview[]` (no answer keys or
 * explanations) from a retained `ResultReviewSnapshot` for idempotent retries
 * after the temporary exam snapshot has been disposed.
 */
export function buildRankedReviewFromSnapshot(
  snapshot: ResultReviewSnapshot,
  manualGrades: ManualGradesMap = {},
): RankedQuestionReview[] {
  return buildQuestionReviewFromSnapshot(snapshot, manualGrades).map((item) => ({
    id: item.id,
    number: item.number,
    ...(item.partId ? { partId: item.partId } : {}),
    ...(item.partTitle ? { partTitle: item.partTitle } : {}),
    isCorrect: item.isCorrect,
    status: item.status,
    ...(item.isSubjective
      ? { isSubjective: true, wordCount: item.wordCount }
      : {}),
    userAnswer: item.userAnswer,
  }));
}

/**
 * Recalculates objective + manual totals strictly from a retained
 * `ResultReviewSnapshot` + `manualGrades`, matching `gradeExam()` semantics
 * (including IELTS Listening/Reading vs Writing separation) without requiring
 * the disposed `generated_exam_instances.resolved_exam`.
 */
export function recalculateGradesFromSnapshot(
  snapshot: ResultReviewSnapshot,
  manualGrades: ManualGradesMap = {},
): GradeResult {
  let manualScoreSum = 0;
  let manualTotalSum = 0;
  let gradedManualCount = 0;
  let subjectiveCount = 0;
  const pendingQuestionIds: string[] = [];
  const unansweredSubjectiveIds: string[] = [];

  for (const item of snapshot.items) {
    if (!item.isSubjective) continue;
    subjectiveCount += 1;
    const manual = manualGrades[item.id];
    const maxScore = item.scoringConfig?.max ?? 10;

    if (manual && Number.isFinite(manual.score)) {
      gradedManualCount += 1;
      manualScoreSum += manual.score;
      if (!snapshot.isIelts) {
        manualTotalSum += manual.maxScore > 0 ? manual.maxScore : maxScore;
      }
    } else if (item.status === "unanswered") {
      unansweredSubjectiveIds.push(item.id);
      if (!snapshot.isIelts) {
        manualTotalSum += maxScore;
      }
    } else {
      pendingQuestionIds.push(item.id);
    }
  }

  const pendingManualCount = pendingQuestionIds.length;
  const hasPendingManual = pendingManualCount > 0;
  const manualScore =
    gradedManualCount > 0
      ? Math.round(manualScoreSum * 100) / 100
      : null;
  const manualTotal =
    !snapshot.isIelts && subjectiveCount > 0 && manualTotalSum > 0
      ? Math.round(manualTotalSum * 100) / 100
      : null;

  const score = snapshot.isIelts
    ? snapshot.objectiveScore
    : Math.round(
        (snapshot.objectiveScore + (gradedManualCount > 0 ? manualScoreSum : 0)) *
          100,
      ) / 100;
  const total = snapshot.isIelts
    ? snapshot.objectiveTotal
    : snapshot.objectiveTotal + (gradedManualCount > 0 ? manualTotalSum : 0);

  return {
    score,
    total,
    objectiveScore: snapshot.objectiveScore,
    objectiveTotal: snapshot.objectiveTotal,
    manualScore,
    manualTotal,
    pendingManualCount,
    gradedManualCount,
    subjectiveCount,
    pendingQuestionIds,
    unansweredSubjectiveIds,
    hasPendingManual,
    wrongQuestions: snapshot.wrongQuestions,
  };
}
