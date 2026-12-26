"use client";

import { useState, type FormEvent } from "react";
import SlideButton from "@/components/ui/SlideButton";
import {
  cardClass,
  inputClass,
  labelClass,
} from "@/components/ui/styles";
import { swissMonoClass } from "@/components/ui/swissStyles";
import { countQuestions } from "@/lib/answers";
import type {
  ExamData,
  ExamDraft,
  ExamMode,
  ExamTarget,
  UserAnswersMap,
} from "@/types/exam";
import TeacherAccessFields from "./TeacherAccessFields";
import { useTeacherAccess } from "./useTeacherAccess";

/** Everything the shell needs to enter the `'active'` phase. */
export interface StartPayload {
  studentName: string;
  className: string;
  teacherName: string;
  mode: ExamMode;
  /** Verified teacher target; `null` for a mock (practice) test. */
  target: ExamTarget | null;
  answers: UserAnswersMap;
  remainingSec: number;
  currentPartIndex: number;
}

interface StartScreenProps {
  exam: ExamData;
  savedDraft: ExamDraft | null;
  onStart: (payload: StartPayload) => void;
  onDiscardDraft: () => void;
}

/** Entry screen: exam summary, student/class form, teacher code and draft. */
export default function StartScreen({
  exam,
  savedDraft,
  onStart,
  onDiscardDraft,
}: StartScreenProps) {
  const [studentName, setStudentName] = useState("");
  const [className, setClassName] = useState("");
  const [error, setError] = useState("");
  const totalQuestions = countQuestions(exam);
  const access = useTeacherAccess(exam.level, exam.id, savedDraft !== null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // Only the student name is required; class and teacher fields are optional.
    const name = studentName.trim();
    const klass = className.trim();

    if (!name) {
      setError("Vui lòng nhập họ và tên.");
      return;
    }

    setError("");
    const base = {
      studentName: name,
      className: klass,
      answers: {},
      remainingSec: exam.durationMin * 60,
      currentPartIndex: 0,
    };

    if (access.state === "mock") {
      onStart({ ...base, teacherName: "", mode: "mock", target: null });
      return;
    }

    // Official mode: the server must confirm the teacher name + report code.
    const teacher = await access.verify();
    if (!teacher) return;

    onStart({
      ...base,
      teacherName: teacher.name,
      mode: "official",
      target: {
        teacherId: teacher.id,
        teacherName: teacher.name,
        reportCode: access.reportCode,
      },
    });
  }

  function handleResume() {
    if (!savedDraft) return;

    onStart({
      studentName: savedDraft.studentName,
      className: savedDraft.className,
      teacherName: savedDraft.teacherName,
      mode: savedDraft.mode,
      target: savedDraft.target,
      answers: savedDraft.answers,
      remainingSec: savedDraft.remainingSec,
      currentPartIndex: savedDraft.currentPartIndex,
    });
  }

  return (
    <section className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div className={`${cardClass} space-y-6 p-5 sm:p-7`}>
        <header className="space-y-1.5 text-center">
          <p
            className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.2em] text-hub-accent`}
          >
            Phòng thi
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-hub-text">
            {exam.title}
          </h1>
          <p className="text-sm text-hub-muted">
            {exam.durationMin} phút
            <span aria-hidden="true" className="mx-1.5">
              ·
            </span>
            {totalQuestions} câu hỏi
          </p>
        </header>

        {savedDraft && (
          <div className="space-y-3 rounded-none border border-amber-500/40 bg-amber-500/10 p-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-amber-200">
                Đã tìm thấy bài làm dở
              </p>
              <p className="text-xs text-amber-200/80">
                {savedDraft.studentName}
                {savedDraft.className ? ` · ${savedDraft.className}` : ""}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <SlideButton
                type="button"
                variant="primary"
                size="md"
                arrow="right"
                onClick={handleResume}
                className="flex-1"
              >
                Tiếp tục làm
              </SlideButton>
              <SlideButton
                type="button"
                variant="secondary"
                size="md"
                arrow="none"
                onClick={onDiscardDraft}
                className="flex-1"
              >
                Làm lại từ đầu
              </SlideButton>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="student-name" className={labelClass}>
              Họ và tên
            </label>
            <input
              id="student-name"
              name="studentName"
              type="text"
              required
              autoComplete="name"
              value={studentName}
              onChange={(event) => setStudentName(event.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="class-name" className={labelClass}>
              Lớp
            </label>
            <input
              id="class-name"
              name="className"
              type="text"
              value={className}
              onChange={(event) => setClassName(event.target.value)}
              className={inputClass}
            />
          </div>

          <TeacherAccessFields access={access} />

          <p className="text-xs text-hub-muted">
            Chỉ bắt buộc nhập Họ và tên. Lớp, Tên giáo viên và Mã báo bài có thể
            để trống.
          </p>

          {error && (
            <p role="alert" className="text-sm font-medium text-rose-400">
              {error}
            </p>
          )}

          <SlideButton
            type="submit"
            variant="primary"
            size="md"
            arrow={access.state === "verifying" ? "none" : "right"}
            className="w-full"
            disabled={!access.canStart}
          >
            {access.state === "verifying"
              ? "Đang kiểm tra mã báo bài..."
              : "Bắt đầu làm bài"}
          </SlideButton>
        </form>
      </div>
    </section>
  );
}
