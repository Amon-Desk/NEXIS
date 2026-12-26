import type { ExamHealthReport } from "@/lib/pipeline/types";
import type {
  ExamCategory,
  ExamData,
  LevelId,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";
import type {
  ExamResultRow,
  TeacherProfile,
  TeacherResponse,
} from "@/lib/types/studio";

/**
 * Client-side helpers shared by the Teacher Studio screens: fetch options,
 * plain-English error extraction and the dashboard's initial data load.
 */

export const STUDIO_NETWORK_ERROR =
  "Không kết nối được máy chủ. Kiểm tra mạng và thử lại.";

const ACCOUNT_FALLBACK_ERROR = "Không tải được thông tin tài khoản.";
const RESULTS_FALLBACK_ERROR = "Không tải được danh sách bài nộp.";

export interface ResultsResponse {
  results?: ExamResultRow[];
}

/** Outcome of the dashboard's first load; `unauthorized` means "go to login". */
export type StudioLoadOutcome =
  | { kind: "unauthorized" }
  | { kind: "error"; message: string }
  | {
      kind: "ready";
      teacher: TeacherProfile;
      results: ExamResultRow[];
      resultsError: string;
    };

/** JSON `RequestInit` for the Studio API routes. */
export function jsonRequest(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

/** Reads the `error` field from a response body, else the fallback. */
export async function readApiError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const payload: unknown = await response.json();
    if (typeof payload === "object" && payload !== null) {
      const message = (payload as { error?: unknown }).error;
      if (typeof message === "string" && message.trim()) return message;
    }
  } catch {
    // Non-JSON body: fall through to the fallback message.
  }
  return fallback;
}

/** Loads the signed-in teacher profile and their submissions in one call. */
export async function loadStudioData(): Promise<StudioLoadOutcome> {
  try {
    const meResponse = await fetch("/api/studio/me", { cache: "no-store" });
    if (meResponse.status === 401) return { kind: "unauthorized" };
    if (!meResponse.ok) {
      return {
        kind: "error",
        message: await readApiError(meResponse, ACCOUNT_FALLBACK_ERROR),
      };
    }

    const me = (await meResponse.json()) as TeacherResponse;
    if (!me.teacher) return { kind: "error", message: ACCOUNT_FALLBACK_ERROR };

    const resultsResponse = await fetch("/api/studio/results", {
      cache: "no-store",
    });
    if (resultsResponse.status === 401) return { kind: "unauthorized" };
    if (!resultsResponse.ok) {
      return {
        kind: "ready",
        teacher: me.teacher,
        results: [],
        resultsError: await readApiError(resultsResponse, RESULTS_FALLBACK_ERROR),
      };
    }

    const payload = (await resultsResponse.json()) as ResultsResponse;
    return {
      kind: "ready",
      teacher: me.teacher,
      results: payload.results ?? [],
      resultsError: "",
    };
  } catch {
    return { kind: "error", message: STUDIO_NETWORK_ERROR };
  }
}

/** One exam file offered by Teacher Studio. */
export interface ExamFileSummary {
  level: LevelId;
  id: string;
  title: string;
  category?: ExamCategory;
  grade?: SchoolGrade;
  semester?: SchoolSemester;
  durationMin?: number;
  questionCount?: number;
  hasAudio?: boolean;
  status?: "draft" | "published";
}

export interface ExamListOutcome {
  unauthorized: boolean;
  exams: ExamFileSummary[];
  error: string;
}

export type ExamLoadOutcome =
  | { kind: "unauthorized" }
  | { kind: "error"; message: string }
  | { kind: "ready"; exam: ExamData; health?: ExamHealthReport };

export type ExamSaveOutcome =
  | { ok: true; exam: ExamData; health?: ExamHealthReport }
  | { ok: false; unauthorized?: boolean; error: string };

const EXAM_LIST_FALLBACK_ERROR = "Không tải được danh sách đề.";
const EXAM_FALLBACK_ERROR = "Không tải được tệp đề.";
const EXAM_SAVE_FALLBACK_ERROR = "Không lưu được tệp đề.";

/** Lists exam files for the coordinate editor; 401 sets `unauthorized`. */
export async function loadExamFiles(): Promise<ExamListOutcome> {
  try {
    const response = await fetch("/api/studio/exams", { cache: "no-store" });
    if (response.status === 401) {
      return { unauthorized: true, exams: [], error: "" };
    }
    if (!response.ok) {
      return {
        unauthorized: false,
        exams: [],
        error: await readApiError(response, EXAM_LIST_FALLBACK_ERROR),
      };
    }
    const payload = (await response.json()) as { exams?: ExamFileSummary[] };
    return { unauthorized: false, exams: payload.exams ?? [], error: "" };
  } catch {
    return {
      unauthorized: false,
      exams: [],
      error: STUDIO_NETWORK_ERROR,
    };
  }
}

/** Loads one exam file by level and id. */
export async function loadExamFile(
  level: LevelId,
  id: string,
): Promise<ExamLoadOutcome> {
  try {
    const response = await fetch(
      `/api/studio/exams/${encodeURIComponent(level)}/${encodeURIComponent(id)}`,
      { cache: "no-store" },
    );
    if (response.status === 401) return { kind: "unauthorized" };
    if (!response.ok) {
      return {
        kind: "error",
        message: await readApiError(response, EXAM_FALLBACK_ERROR),
      };
    }
    const payload = (await response.json()) as {
      exam?: ExamData;
      health?: ExamHealthReport;
    };
    if (!payload.exam) return { kind: "error", message: EXAM_FALLBACK_ERROR };
    return { kind: "ready", exam: payload.exam, health: payload.health };
  } catch {
    return { kind: "error", message: STUDIO_NETWORK_ERROR };
  }
}

/** Creates a new exam file in Teacher Studio. */
export async function createExamFile(
  exam: ExamData,
): Promise<ExamSaveOutcome> {
  try {
    const response = await fetch(
      "/api/studio/exams",
      jsonRequest("POST", { exam }),
    );
    if (response.status === 401) {
      return {
        ok: false,
        unauthorized: true,
        error: "Phiên đăng nhập đã hết hạn.",
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        error: await readApiError(response, EXAM_SAVE_FALLBACK_ERROR),
      };
    }
    const payload = (await response.json()) as {
      exam?: ExamData;
      health?: ExamHealthReport;
    };
    return { ok: true, exam: payload.exam ?? exam, health: payload.health };
  } catch {
    return { ok: false, error: STUDIO_NETWORK_ERROR };
  }
}

/** Saves an edited exam file back to disk (server validates first). */
export async function saveExamFile(
  level: LevelId,
  id: string,
  exam: ExamData,
): Promise<ExamSaveOutcome> {
  try {
    const response = await fetch(
      `/api/studio/exams/${encodeURIComponent(level)}/${encodeURIComponent(id)}`,
      jsonRequest("PUT", { exam }),
    );
    if (response.status === 401) {
      return {
        ok: false,
        unauthorized: true,
        error: "Phiên đăng nhập đã hết hạn.",
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        error: await readApiError(response, EXAM_SAVE_FALLBACK_ERROR),
      };
    }
    const payload = (await response.json()) as {
      exam?: ExamData;
      health?: ExamHealthReport;
    };
    return { ok: true, exam: payload.exam ?? exam, health: payload.health };
  } catch {
    return { ok: false, error: STUDIO_NETWORK_ERROR };
  }
}
