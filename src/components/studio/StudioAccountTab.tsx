"use client";

import StudioAccountDeletePanel from "@/components/studio/StudioAccountDeletePanel";
import StudioAccountPreferencesPanel from "@/components/studio/StudioAccountPreferencesPanel";
import StudioAccountProfilePanel, {
  type AccountFocusRequest,
} from "@/components/studio/StudioAccountProfilePanel";
import StudioAccountSecurityPanel from "@/components/studio/StudioAccountSecurityPanel";
import StudioAccountSheetsPanel from "@/components/studio/StudioAccountSheetsPanel";
import type { ExamResultRow, TeacherProfile } from "@/lib/types/studio";

interface StudioAccountTabProps {
  teacher: TeacherProfile;
  results: ExamResultRow[];
  focusRequest?: AccountFocusRequest | null;
  onUpdated: (teacher: TeacherProfile) => void;
  onDeleted: () => void;
}

/**
 * Self-service Teacher Account tab composed of five clearly separated panels:
 * 1. Thông tin cá nhân
 * 2. Bảo mật
 * 3. Google Sheets
 * 4. Tùy chọn
 * 5. Xóa tài khoản
 */
export default function StudioAccountTab({
  teacher,
  results,
  focusRequest,
  onUpdated,
  onDeleted,
}: StudioAccountTabProps) {
  return (
    <div className="space-y-5">
      <StudioAccountProfilePanel
        teacher={teacher}
        focusRequest={focusRequest}
        onUpdated={onUpdated}
      />
      <StudioAccountSecurityPanel teacher={teacher} onUpdated={onUpdated} />
      <StudioAccountSheetsPanel teacher={teacher} onUpdated={onUpdated} />
      <StudioAccountPreferencesPanel teacher={teacher} onUpdated={onUpdated} />
      <StudioAccountDeletePanel
        teacher={teacher}
        results={results}
        onDeleted={onDeleted}
      />
    </div>
  );
}
