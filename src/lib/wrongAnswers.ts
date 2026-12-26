import type {
  ExamCategory,
  ExamData,
  LevelId,
  Question,
  SchoolGrade,
  SchoolSemester,
  UserAnswersMap,
} from "@/types/exam";
import { resolveExamCategory } from "@/lib/category";
import { isQuestionCorrect } from "@/lib/grading";

/**
 * Local Wrong Answer Review storage (`localStorage`).
 * Stores only anonymous question references and attempt counts; never stores
 * student names, classes, teacher identities, or submission codes.
 */

const STORAGE_KEY = "nexis_wrong_answers";

export interface WrongAnswerRecord {
  /** Composite key `${level}:${examId}:${questionId}`. */
  key: string;
  category: ExamCategory;
  level: LevelId;
  grade?: SchoolGrade;
  semester?: SchoolSemester;
  examId: string;
  examTitle: string;
  questionId: string;
  lastAttemptedAt: number;
  wrongCount: number;
}

export const EMPTY_WRONG_ANSWERS: readonly WrongAnswerRecord[] = Object.freeze(
  [],
);

let cachedRaw: string | null = null;
let cachedList: readonly WrongAnswerRecord[] = EMPTY_WRONG_ANSWERS;

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function wrongAnswerKey(
  level: LevelId,
  examId: string,
  questionId: string,
): string {
  return `${level}:${examId}:${questionId}`;
}

function isValidRecord(value: unknown): value is WrongAnswerRecord {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<WrongAnswerRecord>;
  return (
    typeof candidate.key === "string" &&
    candidate.key.length > 0 &&
    (candidate.category === "certificate" || candidate.category === "school") &&
    typeof candidate.level === "string" &&
    typeof candidate.examId === "string" &&
    typeof candidate.examTitle === "string" &&
    typeof candidate.questionId === "string" &&
    typeof candidate.lastAttemptedAt === "number" &&
    Number.isFinite(candidate.lastAttemptedAt) &&
    typeof candidate.wrongCount === "number" &&
    Number.isFinite(candidate.wrongCount) &&
    candidate.wrongCount >= 1
  );
}

function parseList(raw: string | null): readonly WrongAnswerRecord[] {
  if (!raw) return EMPTY_WRONG_ANSWERS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_WRONG_ANSWERS;
    const valid = parsed.filter(isValidRecord);
    return valid.length > 0 ? valid : EMPTY_WRONG_ANSWERS;
  } catch {
    return EMPTY_WRONG_ANSWERS;
  }
}

function writeList(records: WrongAnswerRecord[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const sorted = [...records].sort(
      (a, b) => b.lastAttemptedAt - a.lastAttemptedAt,
    );
    const raw = JSON.stringify(sorted);
    storage.setItem(STORAGE_KEY, raw);
    cachedRaw = raw;
    cachedList = sorted;
    window.dispatchEvent(new CustomEvent("nexis:wrong-answers-changed"));
  } catch {
    // Storage full or blocked.
  }
}

export function readWrongAnswers(): readonly WrongAnswerRecord[] {
  const storage = getStorage();
  if (!storage) return EMPTY_WRONG_ANSWERS;

  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY_WRONG_ANSWERS;
  }

  if (raw === cachedRaw) return cachedList;
  cachedRaw = raw;
  cachedList = parseList(raw);
  return cachedList;
}

export function subscribeWrongAnswers(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("nexis:wrong-answers-changed", onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("nexis:wrong-answers-changed", onChange);
  };
}

/** Records a single incorrect question attempt without PII. */
export function recordWrongQuestion(
  exam: Pick<ExamData, "id" | "level" | "category" | "grade" | "semester" | "title">,
  question: Pick<Question, "id">,
  now = Date.now(),
): void {
  const key = wrongAnswerKey(exam.level, exam.id, question.id);
  const current = [...readWrongAnswers()];
  const existingIndex = current.findIndex((item) => item.key === key);
  const category = resolveExamCategory(exam);

  if (existingIndex >= 0) {
    const existing = current[existingIndex];
    current[existingIndex] = {
      ...existing,
      examTitle: exam.title,
      lastAttemptedAt: now,
      wrongCount: existing.wrongCount + 1,
    };
  } else {
    current.push({
      key,
      category,
      level: exam.level,
      ...(category === "school" && exam.grade ? { grade: exam.grade } : {}),
      ...(category === "school" && exam.semester
        ? { semester: exam.semester }
        : {}),
      examId: exam.id,
      examTitle: exam.title,
      questionId: question.id,
      lastAttemptedAt: now,
      wrongCount: 1,
    });
  }

  writeList(current);
}

/** Records all incorrect questions from a completed exam attempt. */
export function recordWrongAnswersFromExam(
  exam: ExamData,
  answers: UserAnswersMap,
  now = Date.now(),
): void {
  const current = [...readWrongAnswers()];
  const byKey = new Map(current.map((item) => [item.key, item]));
  const category = resolveExamCategory(exam);
  let changed = false;

  for (const part of exam.parts) {
    for (const question of part.questions) {
      if (isQuestionCorrect(question, answers[question.id])) continue;

      const key = wrongAnswerKey(exam.level, exam.id, question.id);
      const existing = byKey.get(key);
      if (existing) {
        byKey.set(key, {
          ...existing,
          examTitle: exam.title,
          lastAttemptedAt: now,
          wrongCount: existing.wrongCount + 1,
        });
      } else {
        byKey.set(key, {
          key,
          category,
          level: exam.level,
          ...(category === "school" && exam.grade ? { grade: exam.grade } : {}),
          ...(category === "school" && exam.semester
            ? { semester: exam.semester }
            : {}),
          examId: exam.id,
          examTitle: exam.title,
          questionId: question.id,
          lastAttemptedAt: now,
          wrongCount: 1,
        });
      }
      changed = true;
    }
  }

  if (changed) {
    writeList([...byKey.values()]);
  }
}

/** Removes a mastered (or deleted) question from the active review queue. */
export function removeWrongAnswer(key: string): void {
  const current = readWrongAnswers();
  const next = current.filter((item) => item.key !== key);
  if (next.length !== current.length) {
    writeList(next);
  }
}

/** Clears the entire local wrong-answer history. */
export function clearAllWrongAnswers(): void {
  writeList([]);
}
