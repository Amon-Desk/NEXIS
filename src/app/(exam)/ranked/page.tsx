import type { Metadata } from "next";
import { Suspense } from "react";
import RankedExamShell from "@/components/exam/RankedExamShell";
import SlideButton from "@/components/ui/SlideButton";
import { swissMonoClass, swissPanelClass } from "@/components/ui/swissStyles";
import {
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
} from "@/lib/category";
import { parseSkillScope } from "@/lib/modular/skillScopes";
import {
  evaluateRankedAvailability,
  type RankedScopeInput,
} from "@/lib/server/modularRuntime";

export const metadata: Metadata = {
  title: "Thi mô phỏng",
  description:
    "Phòng thi mô phỏng NEXIS — đề thi được tổ hợp từ ngân hàng câu hỏi, hỗ trợ tự luyện ẩn danh hoặc nộp bài cho giáo viên.",
};

type SearchParamsRecord = Record<string, string | string[] | undefined>;

function readParam(
  params: SearchParamsRecord,
  key: string,
): string | null {
  const raw = params[key];
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0];
  return null;
}

function parseRankedScope(params: SearchParamsRecord): RankedScopeInput | null {
  const category = readParam(params, "category");
  if (category === "school") {
    const grade = parseSchoolGrade(readParam(params, "grade"));
    const semester = parseSchoolSemester(readParam(params, "semester"));
    if (!grade || !semester) return null;
    return { category: "school", grade, semester };
  }

  const level = readParam(params, "level");
  if (!isCertificateLevelId(level)) return null;
  return { category: "certificate", level };
}

async function RankedRoom({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const resolved = await searchParams;
  const scope = parseRankedScope(resolved);

  if (!scope) {
    return (
      <RankedUnavailable
        title="Phạm vi thi mô phỏng không hợp lệ"
        reason="Vui lòng chọn chứng chỉ hoặc khối lớp từ trang chủ NEXIS trước khi bắt đầu thi mô phỏng."
      />
    );
  }

  const skillScope =
    scope.category === "school"
      ? "full"
      : parseSkillScope(readParam(resolved, "skillScope"));
  const availability = await evaluateRankedAvailability(scope, skillScope);
  if (!availability.available) {
    return (
      <RankedUnavailable
        title="Chưa mở thi"
        scopeLabel={availability.scopeLabel}
        reason={
          availability.reason ??
          "Phạm vi này hiện chưa mở thi mô phỏng. Bạn vẫn có thể luyện tập với kho đề cố định."
        }
        category={scope.category}
      />
    );
  }

  return (
    <RankedExamShell
      scope={scope}
      skillScope={skillScope}
      availability={availability}
    />
  );
}

function RankedUnavailable({
  title,
  scopeLabel,
  reason,
  category = "certificate",
}: {
  title: string;
  scopeLabel?: string;
  reason: string;
  category?: "certificate" | "school";
}) {
  return (
    <div
      className="exam-shell flex min-h-screen flex-1 flex-col justify-center px-4 py-10 sm:px-6"
      data-category={category}
    >
      <section
        className={`${swissPanelClass} mx-auto flex w-full max-w-lg flex-col items-start gap-4 p-6`}
      >
        <p
          className={`${swissMonoClass} text-[11px] font-semibold tracking-[0.18em] text-hub-accent`}
        >
          THI MÔ PHỎNG {scopeLabel ? `· ${scopeLabel}` : ""}
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-hub-text">
          {title}
        </h1>
        <p className="text-sm leading-relaxed text-hub-muted">{reason}</p>
        <SlideButton href="/" variant="secondary" size="md" arrow="left">
          Quay lại trang chủ để luyện tập
        </SlideButton>
      </section>
    </div>
  );
}

function RankedLoading() {
  return (
    <p className="mx-auto w-full max-w-lg px-4 py-10 text-sm text-zinc-400 sm:px-6">
      Đang tải phòng thi mô phỏng...
    </p>
  );
}

export default function RankedPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  return (
    <main className="flex w-full flex-1 flex-col">
      <Suspense fallback={<RankedLoading />}>
        <RankedRoom searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
