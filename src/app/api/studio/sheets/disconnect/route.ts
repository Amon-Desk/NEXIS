import {
  requireAuthenticatedTeacher,
  studioUnauthorizedResponse,
} from "@/lib/server/studioAuth";
import { updateTeacherProfile } from "@/lib/server/teachers";
import type { TeacherResponse } from "@/lib/types/studio";

/**
 * Disconnects Google Sheets integration for the authenticated teacher without
 * deleting historical exam results or the original Google Spreadsheet.
 */
export async function POST() {
  try {
    const teacher = await requireAuthenticatedTeacher();
    if (!teacher) return studioUnauthorizedResponse();

    const updated = await updateTeacherProfile(teacher.id, {
      sheets_webhook_url: null,
      sheets_spreadsheet_url: null,
      sheets_worksheet_name: null,
      sheets_last_tested_at: null,
      sheets_last_test_status: null,
      sheets_last_test_error: null,
    });

    if (!updated) return studioUnauthorizedResponse();

    const payload: TeacherResponse = { teacher: updated };
    return Response.json(payload);
  } catch (error) {
    console.error("[studio/sheets/disconnect] POST failed:", error);
    return Response.json(
      { error: "Không thể ngắt kết nối Google Sheets. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
