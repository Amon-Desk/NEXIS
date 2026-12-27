import { gradeExam } from "@/lib/grading";
import type { ExamData, UserAnswersMap } from "@/types/exam";
import { isYleLevel, type YleSection } from "./formatRegistry";

export interface YleSkillShieldResult {
  section: YleSection;
  label: string;
  score: number;
  total: number;
  pendingManualCount: number;
  /** Estimated Cambridge YLE Shields (1–5). */
  shields: 1 | 2 | 3 | 4 | 5;
}

/**
 * Converts an objective score ratio (0..1) into an estimated 1–5 Cambridge
 * YLE Shield rating.
 */
export function percentageToYleShields(ratio: number): 1 | 2 | 3 | 4 | 5 {
  if (ratio >= 0.85) return 5;
  if (ratio >= 0.7) return 4;
  if (ratio >= 0.55) return 3;
  if (ratio >= 0.35) return 2;
  return 1;
}

/**
 * Computes per-skill (Listening, Reading & Writing) estimated YLE Shields
 * for Starters, Movers, and Flyers exams. Returns `null` for non-YLE levels.
 */
export function computeYleShieldSummary(
  exam: ExamData,
  answers: UserAnswersMap,
): YleSkillShieldResult[] | null {
  if (!isYleLevel(exam.level)) return null;

  const listeningParts = exam.parts.filter((p) =>
    p.id.toLowerCase().startsWith("l-"),
  );
  const rwParts = exam.parts.filter((p) =>
    p.id.toLowerCase().startsWith("rw-"),
  );

  const results: YleSkillShieldResult[] = [];

  if (listeningParts.length > 0) {
    const g = gradeExam({ ...exam, parts: listeningParts }, answers);
    if (g.objectiveTotal > 0) {
      results.push({
        section: "listening",
        label: "Listening",
        score: g.objectiveScore,
        total: g.objectiveTotal,
        pendingManualCount: g.pendingManualCount,
        shields: percentageToYleShields(g.objectiveScore / g.objectiveTotal),
      });
    }
  }

  if (rwParts.length > 0) {
    const g = gradeExam({ ...exam, parts: rwParts }, answers);
    if (g.objectiveTotal > 0) {
      results.push({
        section: "reading_writing",
        label: "Reading & Writing",
        score: g.objectiveScore,
        total: g.objectiveTotal,
        pendingManualCount: g.pendingManualCount,
        shields: percentageToYleShields(g.objectiveScore / g.objectiveTotal),
      });
    }
  }

  return results.length > 0 ? results : null;
}
