import { testSheetsConnection } from "@/lib/server/sheets";
import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { updateTeacherProfile } from "@/lib/server/teachers";
import {
  parseJsonBody,
  validateSheetsSpreadsheetUrl,
  validateSheetsWebhookUrl,
  validateWorksheetName,
} from "@/lib/server/validation";
import type { SheetsTestResponse } from "@/lib/types/studio";

export async function POST(request: Request) {
  try {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const body = (await parseJsonBody(request)) ?? {};

    let webhookUrl = teacher.sheets_webhook_url;
    if ("sheetsWebhookUrl" in body) {
      const parsed = validateSheetsWebhookUrl(body.sheetsWebhookUrl);
      if (!parsed.ok) {
        return Response.json(
          {
            error:
              "Liên kết Apps Script không hợp lệ. Chỉ chấp nhận link dạng https://script.google.com/.../exec.",
          },
          { status: 400 },
        );
      }
      webhookUrl = parsed.value;
    }

    let spreadsheetUrl = teacher.sheets_spreadsheet_url;
    if ("sheetsSpreadsheetUrl" in body) {
      const parsed = validateSheetsSpreadsheetUrl(body.sheetsSpreadsheetUrl);
      if (!parsed.ok) {
        return Response.json(
          {
            error:
              "Liên kết Google Sheets không hợp lệ. Chỉ chấp nhận link dạng https://docs.google.com/spreadsheets/...",
          },
          { status: 400 },
        );
      }
      spreadsheetUrl = parsed.value;
    }

    let worksheetName = teacher.sheets_worksheet_name;
    if ("sheetsWorksheetName" in body) {
      const parsed = validateWorksheetName(body.sheetsWorksheetName);
      if (!parsed.ok) {
        return Response.json(
          { error: "Tên trang tính không hợp lệ." },
          { status: 400 },
        );
      }
      worksheetName = parsed.value;
    }

    if (!webhookUrl) {
      return Response.json(
        {
          error:
            "Vui lòng nhập liên kết Apps Script webhook (https://script.google.com/.../exec) trước khi kiểm tra kết nối.",
        },
        { status: 400 },
      );
    }

    const testedAt = new Date().toISOString();
    const outcome = await testSheetsConnection(webhookUrl, {
      spreadsheetUrl,
      worksheetName,
    });

    const updated = await updateTeacherProfile(teacher.id, {
      sheets_last_tested_at: testedAt,
      sheets_last_test_status: outcome.connected ? "connected" : "error",
      sheets_last_test_error: outcome.connected ? null : outcome.message,
    });

    const payload: SheetsTestResponse = {
      ok: true,
      connected: outcome.connected,
      message: outcome.message,
      testedAt,
      ...(updated ? { teacher: updated } : {}),
    };
    return Response.json(payload);
  } catch (error) {
    console.error("[studio/sheets/test] POST failed:", error);
    return Response.json(
      { error: "Không thể kiểm tra kết nối Google Sheets. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
