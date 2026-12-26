import type { SubmitPayload } from "@/types/exam";

/** How long the server waits for the Apps Script webhook. */
export const SHEETS_TIMEOUT_MS = 8_000;

export interface SheetsForwardResult {
  sent: boolean;
  error?: string;
}

export interface SheetsTestResult {
  connected: boolean;
  message: string;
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

/**
 * Tests reachability and write-endpoint readiness of a teacher's Google Apps
 * Script webhook using a non-destructive dry-run payload so existing student
 * records are never overwritten.
 */
export async function testSheetsConnection(
  webhookUrl: string,
  options?: { spreadsheetUrl?: string | null; worksheetName?: string | null },
): Promise<SheetsTestResult> {
  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "test_connection",
        dryRun: true,
        spreadsheetUrl: options?.spreadsheetUrl ?? undefined,
        sheetName: options?.worksheetName ?? undefined,
        timestamp: new Date().toISOString(),
      }),
      redirect: "follow",
      signal: AbortSignal.timeout(SHEETS_TIMEOUT_MS),
    });

    if (!response.ok) {
      return {
        connected: false,
        message: `Webhook phản hồi lỗi HTTP ${response.status}. Kiểm tra quyền truy cập "Anyone" trên Apps Script.`,
      };
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        const body = (await response.json()) as { ok?: unknown; error?: unknown };
        if (body.ok === false) {
          const detail =
            typeof body.error === "string" && body.error.trim()
              ? body.error.trim()
              : "Webhook báo lỗi cấu hình hoặc thiếu quyền ghi.";
          return { connected: false, message: detail };
        }
      } catch {
        // Non-strict JSON response from Apps Script: HTTP 2xx is still valid.
      }
    }

    return {
      connected: true,
      message:
        "Kết nối thành công. Webhook phản hồi hợp lệ (kiểm tra an toàn, không ghi đè dữ liệu học sinh).",
    };
  } catch (error) {
    const detail =
      error instanceof Error && error.name === "TimeoutError"
        ? "Hết thời gian chờ phản hồi từ Google Apps Script."
        : "Không thể kết nối tới Google Apps Script webhook.";
    return { connected: false, message: detail };
  }
}
