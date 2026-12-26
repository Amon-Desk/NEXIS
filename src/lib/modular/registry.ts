import type { ExamData } from "@/types/exam";
import { tagExam } from "./tagger";
import type {
  ClassificationCoverageReport,
  MetadataAuditStatus,
  PaperModuleRecord,
  PartModuleRecord,
  QuestionBankRecord,
  RegistrySnapshot,
  SourceOrigin,
} from "./types";

export interface SourceExamInput {
  exam: ExamData;
  origin: SourceOrigin;
}

/**
 * Builds an in-memory Question Bank, Part Module, and Paper Module registry
 * from authoritative source ExamData JSONs (bundled files and/or overrides).
 */
export function buildRegistryFromExams(
  sources: readonly SourceExamInput[],
): RegistrySnapshot {
  const paperModules: PaperModuleRecord[] = [];
  const modules: PartModuleRecord[] = [];
  const questions: QuestionBankRecord[] = [];
  const sourceExams = new Map<
    string,
    { exam: ExamData; origin: SourceOrigin; sourceHash: string }
  >();

  for (const { exam, origin } of sources) {
    const key = `${exam.level}:${exam.id}`;
    const tagged = tagExam(exam, origin);
    sourceExams.set(key, { exam, origin, sourceHash: tagged.sourceHash });
    paperModules.push(...tagged.paperModules);
    modules.push(...tagged.modules);
    questions.push(...tagged.questions);
  }

  return {
    sourceCount: sourceExams.size,
    paperCount: paperModules.length,
    moduleCount: modules.length,
    questionCount: questions.length,
    paperModules,
    modules,
    questions,
    sourceExams,
  };
}

export interface RegistryAuditSummary {
  sourceCount: number;
  paperCount: number;
  moduleCount: number;
  questionCount: number;
  atomicModules: number;
  composableModules: number;
  atomicQuestions: number;
  composableQuestions: number;
  needsReviewModules: number;
  needsReviewQuestions: number;
  byCategory: Record<string, number>;
  bySkill: Record<string, number>;
}

/** Produces a concise audit summary of a registry snapshot. */
export function summarizeRegistry(
  snapshot: RegistrySnapshot,
): RegistryAuditSummary {
  const byCategory: Record<string, number> = {};
  const bySkill: Record<string, number> = {};

  let atomicModules = 0;
  let composableModules = 0;
  let needsReviewModules = 0;

  for (const mod of snapshot.modules) {
    if (mod.compositionMode === "atomic") atomicModules += 1;
    else composableModules += 1;
    if (mod.auditStatus === "needs_review") needsReviewModules += 1;
  }

  let atomicQuestions = 0;
  let composableQuestions = 0;
  let needsReviewQuestions = 0;

  for (const q of snapshot.questions) {
    if (q.compositionMode === "atomic") atomicQuestions += 1;
    else composableQuestions += 1;
    if (q.auditStatus === "needs_review") needsReviewQuestions += 1;
    byCategory[q.category] = (byCategory[q.category] ?? 0) + 1;
    bySkill[q.skill] = (bySkill[q.skill] ?? 0) + 1;
  }

  return {
    sourceCount: snapshot.sourceCount,
    paperCount: snapshot.paperCount,
    moduleCount: snapshot.moduleCount,
    questionCount: snapshot.questionCount,
    atomicModules,
    composableModules,
    atomicQuestions,
    composableQuestions,
    needsReviewModules,
    needsReviewQuestions,
    byCategory,
    bySkill,
  };
}

/** Computes classification lifecycle coverage & source-revision staleness metrics. */
export function buildClassificationCoverageReport(
  snapshot: RegistrySnapshot,
  previousHashes?: ReadonlyMap<string, string>,
): ClassificationCoverageReport {
  const modulesByStatus: Record<MetadataAuditStatus, number> = {
    unclassified: 0,
    classified: 0,
    needs_review: 0,
    verified: 0,
  };
  const questionsByStatus: Record<MetadataAuditStatus, number> = {
    unclassified: 0,
    classified: 0,
    needs_review: 0,
    verified: 0,
  };

  let staleModules = 0;
  let staleQuestions = 0;

  for (const mod of snapshot.modules) {
    modulesByStatus[mod.auditStatus] += 1;
    const prevHash = previousHashes?.get(mod.moduleId);
    if (prevHash && prevHash !== mod.source.sourceHash) {
      staleModules += 1;
    }
  }

  for (const q of snapshot.questions) {
    questionsByStatus[q.auditStatus] += 1;
    const prevHash = previousHashes?.get(q.bankId);
    if (prevHash && prevHash !== q.source.sourceHash) {
      staleQuestions += 1;
    }
  }

  const pct = (part: number, total: number) =>
    total > 0 ? Math.round((part / total) * 1000) / 10 : 0;

  const classifiedMods = modulesByStatus.classified + modulesByStatus.verified;
  const classifiedQs = questionsByStatus.classified + questionsByStatus.verified;

  return {
    totalSources: snapshot.sourceCount,
    totalModules: snapshot.moduleCount,
    totalQuestions: snapshot.questionCount,
    modulesByStatus,
    questionsByStatus,
    classifiedModulePct: pct(classifiedMods, snapshot.moduleCount),
    classifiedQuestionPct: pct(classifiedQs, snapshot.questionCount),
    verifiedModulePct: pct(modulesByStatus.verified, snapshot.moduleCount),
    verifiedQuestionPct: pct(questionsByStatus.verified, snapshot.questionCount),
    staleModules,
    staleQuestions,
  };
}
