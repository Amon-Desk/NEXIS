"use client";

import Link from "next/link";
import { secondaryButtonClass } from "@/components/ui/styles";
import { countAnswered, countQuestions } from "@/lib/answers";
import type {
  ExamData,
  ExamPart,
  UserAnswer,
  UserAnswersMap,
} from "@/types/exam";
import AudioPlayer from "./AudioPlayer";
import ExamTopBar from "./ExamTopBar";
import PartContent from "./PartContent";
import { PartPager, PartTabs } from "./PartNav";

interface ActiveExamViewProps {
  exam: ExamData;
  /** Current part; `undefined` only for a malformed exam with no parts. */
  part: ExamPart | undefined;
  currentPartIndex: number;
  answers: UserAnswersMap;
  remainingSec: number;
  seek: { sec?: number; trigger: number };
  onSubmit: () => void;
  onAnswerChange: (questionId: string, value: UserAnswer) => void;
  onGoToPart: (index: number) => void;
  onJumpToPartAudio: (sec: number | undefined) => void;
}

/** The running exam: top bar, part tabs, shared audio and question content. */
export default function ActiveExamView({
  exam,
  part,
  currentPartIndex,
  answers,
  remainingSec,
  seek,
  onSubmit,
  onAnswerChange,
  onGoToPart,
  onJumpToPartAudio,
}: ActiveExamViewProps) {
  if (!part) {
    return (
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start gap-4 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
          {exam.title}
        </h1>
        <p className="text-zinc-400">Đề thi này chưa có phần nào để làm.</p>
        <Link href="/" className={secondaryButtonClass}>
          ← Quay lại trang chủ
        </Link>
      </section>
    );
  }

  const totalQuestions = countQuestions(exam);
  const answeredCount = countAnswered(exam, answers);
  const audioSrc = part.audioPath ?? exam.audioPath;
  const partAudioStartSec = part.audioStartSec;
  const canJumpToPartAudio = partAudioStartSec !== undefined && Boolean(audioSrc);

  return (
    <div className="flex w-full flex-1 flex-col">
      <ExamTopBar
        title={exam.title}
        remainingSec={remainingSec}
        answeredCount={answeredCount}
        totalQuestions={totalQuestions}
        onSubmit={onSubmit}
      />

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
        <PartTabs
          parts={exam.parts}
          currentIndex={currentPartIndex}
          onSelect={onGoToPart}
        />

        {/* One audio element for the whole shell so switching parts never interrupts playback. */}
        <AudioPlayer
          src={audioSrc}
          seekToSec={seek.sec}
          seekTrigger={seek.trigger}
        >
          {canJumpToPartAudio && (
            <button
              type="button"
              className={`${secondaryButtonClass} w-full sm:w-auto`}
              onClick={() => onJumpToPartAudio(partAudioStartSec)}
            >
              Nghe từ đầu phần này
            </button>
          )}
        </AudioPlayer>

        <PartContent part={part} answers={answers} onAnswerChange={onAnswerChange} />

        <PartPager
          parts={exam.parts}
          currentIndex={currentPartIndex}
          onSelect={onGoToPart}
        />
      </div>
    </div>
  );
}
