import fs from "node:fs";
import path from "node:path";
import type { ExamData } from "@/types/exam";
import { isListeningOrAudioPart, tagExam } from "./tagger";
import type { AudioDependencyType, PaperModuleRecord } from "./types";

export interface ListeningExamAuditItem {
  level: string;
  examId: string;
  paperModuleId: string;
  audioDependencyType: AudioDependencyType;
  sharedExamAudio: string | null;
  partCount: number;
  partIds: string[];
  hasTimestamps: boolean;
  missingMediaPaths: string[];
  timestampIssues: string[];
  issues: string[];
}

export interface ListeningDependencyAuditReport {
  passed: boolean;
  auditedExams: number;
  registeredPaperBundles: number;
  byAudioDependencyType: Record<AudioDependencyType, number>;
  items: ListeningExamAuditItem[];
  issues: string[];
}

function isRemoteUrl(mediaPath: string): boolean {
  return /^https?:\/\//i.test(mediaPath.trim());
}

function checkMediaExists(mediaPath: string, publicDir: string): boolean {
  if (!mediaPath || isRemoteUrl(mediaPath)) return true;
  const cleaned = mediaPath.replace(/^\/+/, "");
  return fs.existsSync(path.join(publicDir, cleaned));
}

/**
 * Retroactively audits all audio-dependent examinations (Starters, Movers,
 * Flyers, KET, PET, IELTS, and any audio-bearing School exams) without
 * modifying any original JSON or audio files.
 *
 * Verifies:
 * - Shared exam-level audio & shared Listening-paper audio
 * - Part-level audio & cross-part audio dependencies
 * - Audio timestamps (`audioStartSec` non-negative & monotonic per shared track)
 * - Missing or invalid audio/image media references on disk (when `publicDir` is provided)
 * - Paper-level bundle registration in Question Bank metadata
 */
export function auditListeningDependencies(
  exams: readonly ExamData[],
  options: { publicDir?: string } = {},
): ListeningDependencyAuditReport {
  const byAudioDependencyType: Record<AudioDependencyType, number> = {
    none: 0,
    "exam-shared": 0,
    "paper-shared": 0,
    "part-local": 0,
    "cross-part": 0,
    uncertain: 0,
  };

  const items: ListeningExamAuditItem[] = [];
  const allIssues: string[] = [];
  const registeredBundles: PaperModuleRecord[] = [];

  for (const exam of exams) {
    const listeningParts = exam.parts.filter((part) =>
      isListeningOrAudioPart(part),
    );
    if (!exam.audioPath && listeningParts.length === 0) {
      continue;
    }

    const tagged = tagExam(exam);
    const paper = tagged.paperModules.find((p) => p.paper === "listening");
    if (!paper) {
      const msg = `${exam.level}/${exam.id}: has exam-level audio "${exam.audioPath}" but no Listening parts were registered.`;
      allIssues.push(msg);
      continue;
    }

    registeredBundles.push(paper);
    byAudioDependencyType[paper.mediaDependencies.audioDependencyType] += 1;

    const missingMediaPaths: string[] = [];
    const timestampIssues: string[] = [];
    const examIssues: string[] = [];

    if (paper.mediaDependencies.audioDependencyType === "uncertain") {
      examIssues.push(
        `${exam.level}/${exam.id}: Listening paper has missing or uncertain audio.`,
      );
    }

    // Validate timestamps: non-negative and monotonically non-decreasing per shared track.
    const lastOffsetByTrack = new Map<string, number>();
    let hasTimestamps = false;
    for (const part of listeningParts) {
      const track = part.audioPath ?? exam.audioPath ?? "";
      if (part.audioStartSec !== undefined) {
        hasTimestamps = true;
        if (
          typeof part.audioStartSec !== "number" ||
          !Number.isFinite(part.audioStartSec) ||
          part.audioStartSec < 0
        ) {
          timestampIssues.push(
            `${exam.level}/${exam.id}/${part.id}: invalid audioStartSec (${String(part.audioStartSec)}).`,
          );
        } else if (track) {
          const prev = lastOffsetByTrack.get(track);
          if (prev !== undefined && part.audioStartSec < prev) {
            timestampIssues.push(
              `${exam.level}/${exam.id}/${part.id}: audioStartSec (${part.audioStartSec}s) regresses behind previous part (${prev}s) on shared track "${track}".`,
            );
          }
          lastOffsetByTrack.set(track, part.audioStartSec);
        }
      }
    }

    // Verify all referenced audio and image assets exist when publicDir is supplied.
    if (options.publicDir) {
      const mediaToCheck = [
        ...paper.mediaDependencies.audioPaths,
        ...paper.mediaDependencies.imagePaths,
      ];
      for (const mediaPath of mediaToCheck) {
        if (!checkMediaExists(mediaPath, options.publicDir)) {
          missingMediaPaths.push(mediaPath);
        }
      }
      if (missingMediaPaths.length > 0) {
        examIssues.push(
          `${exam.level}/${exam.id}: missing media file(s): ${missingMediaPaths.join(", ")}`,
        );
      }
    }

    examIssues.push(...timestampIssues);
    allIssues.push(...examIssues);

    items.push({
      level: exam.level,
      examId: exam.id,
      paperModuleId: paper.paperModuleId,
      audioDependencyType: paper.mediaDependencies.audioDependencyType,
      sharedExamAudio: exam.audioPath ?? null,
      partCount: paper.partCount,
      partIds: paper.partIds,
      hasTimestamps,
      missingMediaPaths,
      timestampIssues,
      issues: examIssues,
    });
  }

  return {
    passed: allIssues.length === 0,
    auditedExams: items.length,
    registeredPaperBundles: registeredBundles.length,
    byAudioDependencyType,
    items,
    issues: allIssues,
  };
}
