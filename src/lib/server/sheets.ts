import type { SubmitPayload } from "@/types/exam";

/** How long the server waits for the Apps Script webhook. */
export const SHEETS_TIMEOUT_MS = 8_000;

export interface SheetsForwardResult {
  sent: boolean;
  error?: string;
}

/**
 * Forwards the graded result row to a teacher's Google Apps Script webhook.
 * Never throws: callers keep the Studio save successful even on failure.
 */
export async function forwardToSheets(
  url: string,
  payload: SubmitPayload,
): Promise<SheetsForwardResult> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: AbortSignal.timeout(SHEETS_TIMEOUT_MS),
    });

    if (!response.ok) {
      return { sent: false, error: `HTTP ${response.status}` };
    }

    return { sent: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { sent: false, error: message };
  }
}
