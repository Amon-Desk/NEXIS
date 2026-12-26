"use client";

import { inputClass, labelClass } from "@/components/ui/styles";
import type { UseTeacherAccessResult } from "./useTeacherAccess";

interface TeacherAccessFieldsProps {
  access: UseTeacherAccessResult;
}

/**
 * Teacher name + report code inputs. Leaving both empty switches the exam to
 * mock (practice) mode; filling both requires a successful verification.
 */
export default function TeacherAccessFields({
  access,
}: TeacherAccessFieldsProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="teacher-name" className={labelClass}>
          Tên giáo viên
        </label>
        <input
          id="teacher-name"
          name="teacherName"
          type="text"
          autoComplete="off"
          placeholder="Ví dụ: Mr. Amon / Ms. Jasmin"
          value={access.teacherName}
          onChange={(event) => access.setTeacherName(event.target.value)}
          className={inputClass}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="report-code" className={labelClass}>
          Mã báo bài
        </label>
        <input
          id="report-code"
          name="reportCode"
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={3}
          placeholder="VD: A1B"
          value={access.reportCode}
          onChange={(event) => access.setReportCode(event.target.value)}
          className={`${inputClass} tracking-[0.3em] uppercase placeholder:tracking-normal placeholder:normal-case`}
        />
      </div>

      {access.state === "mock" && (
        <p className="text-xs text-hub-muted">
          Đang ở chế độ luyện tập: kết quả chỉ được chấm trên máy này và không
          gửi cho giáo viên. Nhập Tên giáo viên và Mã báo bài để nộp bài chính
          thức.
        </p>
      )}

      {access.hint && (
        <p className="text-xs text-amber-300">{access.hint}</p>
      )}

      {access.state === "locked" && (
        <div
          role="alert"
          className="space-y-1 rounded-none border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200"
        >
          <p className="font-semibold">Hỏi giáo viên mã nộp bài</p>
          <p className="text-xs text-rose-200/90">
            Bạn đã nhập sai quá số lần cho phép. Thử lại sau{" "}
            <span className="font-semibold tabular-nums">
              {access.lockSeconds}s
            </span>
            .
          </p>
        </div>
      )}

      {access.error && (
        <p role="alert" className="text-sm font-medium text-rose-400">
          {access.error}
        </p>
      )}
    </div>
  );
}
