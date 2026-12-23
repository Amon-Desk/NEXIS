import type {
  ExamResultRow,
  TeacherProfile,
  TeacherResponse,
} from "@/lib/types/studio";

/**
 * Client-side helpers shared by the Teacher Studio screens: fetch options,
 * Vietnamese error extraction and the dashboard's initial data load.
 */

export const STUDIO_NETWORK_ERROR =
  "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.";

const ACCOUNT_FALLBACK_ERROR = "Không thể tải thông tin tài khoản.";
const RESULTS_FALLBACK_ERROR = "Không thể tải danh sách bài nộp.";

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

/** Reads the Vietnamese `error` field from a response body, else the fallback. */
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
