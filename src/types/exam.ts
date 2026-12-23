/** Supported exam levels, from Cambridge Young Learners up to IELTS. */
export type LevelId =
  | "starters"
  | "movers"
  | "flyers"
  | "ket"
  | "pet"
  | "ielts";

export interface CatalogItem {
  id: string;
  level: LevelId;
  title: string;
  durationMin: number;
  questionCount: number;
  hasAudio: boolean;
  tags?: string[];
}

interface QuestionBase {
  id: string;
  number: number;
  prompt: string;
  imagePath?: string;
  /** Defaults to 1 when omitted. */
  points?: number;
}

export interface McqQuestion extends QuestionBase {
  type: "mcq";
  options: { id: string; text: string; imagePath?: string }[];
  /** Id of the correct option. */
  answer: string;
}

export interface FillBlankQuestion extends QuestionBase {
  type: "fill_blank";
  acceptedAnswers: string[];
}

export interface TrueFalseQuestion extends QuestionBase {
  type: "true_false";
  /** Labels for the two choices, defaults to ["True", "False"]. */
  labels?: [string, string];
  answer: "true" | "false";
}

export interface MatchingQuestion extends QuestionBase {
  type: "matching";
  leftItems: { id: string; text: string }[];
  rightItems: { id: string; text: string }[];
  /** Map of left item id -> correct right item id. */
  answers: Record<string, string>;
}

export type Question =
  | McqQuestion
  | FillBlankQuestion
  | TrueFalseQuestion
  | MatchingQuestion;

export interface ExamPart {
  id: string;
  title: string;
  instruction: string;
  audioPath?: string;
  audioStartSec?: number;
  passage?: string;
  imagePath?: string;
  questions: Question[];
}

export interface ExamData {
  id: string;
  level: LevelId;
  title: string;
  durationMin: number;
  audioPath?: string;
  parts: ExamPart[];
}

/** Answer for a single question; keyed by question id inside `UserAnswersMap`. */
export type UserAnswer = string | Record<string, string>;

export type UserAnswersMap = Record<string, UserAnswer>;

/** `mock` is a local practice test; `official` submits to a verified teacher. */
export type ExamMode = "mock" | "official";

/** Teacher target verified through `POST /api/student/verify`. */
export interface ExamTarget {
  teacherId: string;
  teacherName: string;
  reportCode: string;
}

/** Draft auto-saved to localStorage while the exam is in progress. */
export interface ExamDraft {
  studentName: string;
  className: string;
  teacherName: string;
  mode: ExamMode;
  /** Present only in `official` mode. */
  target: ExamTarget | null;
  answers: UserAnswersMap;
  remainingSec: number;
  currentPartIndex: number;
}

export interface SubmitPayload {
  timestamp: string;
  teacherName: string;
  studentName: string;
  className: string;
  examId: string;
  examTitle: string;
  score: number;
  total: number;
  durationSec: number;
  wrongQuestions: string;
}
