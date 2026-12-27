import crypto from "node:crypto";
import { isImageQuestion, questionPointCount } from "@/lib/imageScoring";
import { resolvePartLayout } from "@/lib/partLayout";
import { isYleLevel, validateYlePartFormat } from "@/lib/yle";
import type {
  CertificateLevelId,
  ExamData,
  ExamPart,
  Question,
} from "@/types/exam";
import {
  validateControlledTags,
  type TaxonomyDomain,
} from "./taxonomy";
import type {
  AudioDependencyType,
  CertificateMetadataProfile,
  CompositionMode,
  DependencyScope,
  EditorialDifficulty,
  MediaDependencies,
  MetadataAuditStatus,
  PaperModuleRecord,
  PartModuleRecord,
  QuestionBankRecord,
  SourceOrigin,
} from "./types";

/** Computes a stable SHA-256 content hash for an ExamData payload. */
export function computeExamSourceHash(exam: ExamData): string {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(exam))
    .digest("hex")
    .slice(0, 32);
}

/** Normalizes an instruction string into a short fingerprint for compatibility checks. */
export function fingerprintInstruction(instruction: string): string {
  const normalized = instruction
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  return crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 12);
}

/** Returns true if a part is a Listening section or has any audio dependency. */
export function isListeningOrAudioPart(part: ExamPart): boolean {
  return (
    part.id.toLowerCase().startsWith("l-") ||
    part.title.toLowerCase().includes("listening") ||
    Boolean(part.audioPath) ||
    typeof part.audioStartSec === "number"
  );
}

/**
 * Classifies how a Listening / audio-dependent part depends on audio within
 * its source exam. Uncertain or shared audio always defaults to paper-level
 * atomicity unless explicitly verified otherwise.
 */
function classifyAudioDependency(
  exam: ExamData,
  part: ExamPart,
  listeningParts: readonly ExamPart[],
): {
  audioDependencyType: AudioDependencyType;
  effectiveAudioPath: string | null;
  sharedAcrossPaper: boolean;
} {
  const isListening = isListeningOrAudioPart(part);
  if (!isListening) {
    return {
      audioDependencyType: "none",
      effectiveAudioPath: null,
      sharedAcrossPaper: false,
    };
  }

  const effectiveAudioPath = part.audioPath ?? exam.audioPath ?? null;
  if (!effectiveAudioPath) {
    return {
      audioDependencyType: "uncertain",
      effectiveAudioPath: null,
      sharedAcrossPaper: true,
    };
  }

  const partsUsingSameAudio = listeningParts.filter(
    (p) => (p.audioPath ?? exam.audioPath ?? null) === effectiveAudioPath,
  );
  const hasTimestamps = partsUsingSameAudio.some(
    (p) => typeof p.audioStartSec === "number",
  );

  if (partsUsingSameAudio.length > 1) {
    if (hasTimestamps) {
      return {
        audioDependencyType: "cross-part",
        effectiveAudioPath,
        sharedAcrossPaper: true,
      };
    }
    if (exam.audioPath && effectiveAudioPath === exam.audioPath) {
      return {
        audioDependencyType: "exam-shared",
        effectiveAudioPath,
        sharedAcrossPaper: true,
      };
    }
    return {
      audioDependencyType: "paper-shared",
      effectiveAudioPath,
      sharedAcrossPaper: true,
    };
  }

  if (exam.audioPath && effectiveAudioPath === exam.audioPath) {
    return {
      audioDependencyType: "exam-shared",
      effectiveAudioPath,
      sharedAcrossPaper: true,
    };
  }

  return {
    audioDependencyType: "part-local",
    effectiveAudioPath,
    sharedAcrossPaper: false,
  };
}

function collectMediaDependencies(
  exam: ExamData,
  part: ExamPart,
  listeningParts: readonly ExamPart[],
  defaultScope: DependencyScope,
  question?: Question,
): MediaDependencies {
  const audioSet = new Set<string>();
  const imageSet = new Set<string>();

  const isListening = isListeningOrAudioPart(part);
  const audioClass = classifyAudioDependency(exam, part, listeningParts);

  if (audioClass.effectiveAudioPath) {
    audioSet.add(audioClass.effectiveAudioPath);
  }

  if (part.imagePath) imageSet.add(part.imagePath);
  for (const p of part.imagePaths ?? []) {
    if (p) imageSet.add(p);
  }

  const targetQuestions = question ? [question] : part.questions;
  let hasCoordinates = false;

  for (const q of targetQuestions) {
    if (q.imagePath) imageSet.add(q.imagePath);
    if (q.type === "mcq") {
      for (const opt of q.options) {
        if (opt.imagePath) imageSet.add(opt.imagePath);
      }
    }
    if (isImageQuestion(q)) {
      hasCoordinates = true;
    }
  }

  const hasPassage = Boolean(part.passage && part.passage.trim().length > 0);
  const hasSpread = Boolean(part.imagePaths && part.imagePaths.length > 1);

  // Listening/audio-dependent parts default to paper-level atomicity until explicitly verified.
  const dependencyScope: DependencyScope = isListening ? "paper" : defaultScope;

  let dependencyBundleKey: string | null = null;
  if (isListening) {
    dependencyBundleKey = `${exam.level}:${exam.id}:paper:listening`;
  } else if ((part.imagePath || hasSpread) && !question) {
    dependencyBundleKey = `${exam.level}:${exam.id}:part-media:${part.id}`;
  }

  return {
    audioPaths: [...audioSet],
    imagePaths: [...imageSet],
    hasPassage,
    hasCoordinates,
    hasSpread,
    dependencyBundleKey,
    dependencyScope,
    audioDependencyType: audioClass.audioDependencyType,
    audioStartSec:
      typeof part.audioStartSec === "number" ? part.audioStartSec : null,
    independentPartVerified: false,
  };
}

/* -------------------------------------------------------------------------
 * Certificate canonical part classification
 * ---------------------------------------------------------------------- */

interface CanonicalCertSpec {
  paper: CertificateMetadataProfile["paper"];
  canonicalPartType: string;
  taskType: string;
  skill: TaxonomyDomain;
  tags: string[];
  difficulty: EditorialDifficulty;
}

const CERTIFICATE_PART_MAP: Record<string, Record<string, CanonicalCertSpec>> = {
  starters: {
    "l-p1": { paper: "listening", canonicalPartType: "starters.listening.picture-matching", taskType: "image_pin_matching", skill: "listening", tags: ["listening.picture-matching"], difficulty: "easy" },
    "l-p2": { paper: "listening", canonicalPartType: "starters.listening.note-completion", taskType: "fill_blank", skill: "listening", tags: ["listening.note-completion"], difficulty: "easy" },
    "l-p3": { paper: "listening", canonicalPartType: "starters.listening.picture-mcq", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "easy" },
    "l-p4": { paper: "listening", canonicalPartType: "starters.listening.color-and-write", taskType: "image_color_drop", skill: "listening", tags: ["listening.color-and-write"], difficulty: "medium" },
    "rw-p1": { paper: "reading-writing", canonicalPartType: "starters.rw.picture-tick-cross", taskType: "true_false", skill: "reading", tags: ["reading.true-false", "vocabulary.definition-matching"], difficulty: "easy" },
    "rw-p2": { paper: "reading-writing", canonicalPartType: "starters.rw.picture-yes-no", taskType: "true_false", skill: "reading", tags: ["reading.true-false"], difficulty: "easy" },
    "rw-p3": { paper: "reading-writing", canonicalPartType: "starters.rw.word-unscramble", taskType: "fill_blank", skill: "vocabulary", tags: ["vocabulary.spelling"], difficulty: "easy" },
    "rw-p4": { paper: "reading-writing", canonicalPartType: "starters.rw.picture-cloze", taskType: "fill_blank", skill: "reading", tags: ["reading.cloze", "vocabulary.lexical-choice"], difficulty: "medium" },
    "rw-p5": { paper: "reading-writing", canonicalPartType: "starters.rw.story-picture-questions", taskType: "fill_blank", skill: "reading", tags: ["reading.story-completion"], difficulty: "medium" },
  },
  movers: {
    "l-p1": { paper: "listening", canonicalPartType: "movers.listening.picture-matching", taskType: "image_pin_matching", skill: "listening", tags: ["listening.picture-matching"], difficulty: "easy" },
    "l-p2": { paper: "listening", canonicalPartType: "movers.listening.note-completion", taskType: "fill_blank", skill: "listening", tags: ["listening.note-completion"], difficulty: "medium" },
    "l-p3": { paper: "listening", canonicalPartType: "movers.listening.multiple-matching", taskType: "mcq", skill: "listening", tags: ["listening.multiple-matching"], difficulty: "medium" },
    "l-p4": { paper: "listening", canonicalPartType: "movers.listening.picture-mcq", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "medium" },
    "l-p5": { paper: "listening", canonicalPartType: "movers.listening.color-and-write", taskType: "image_color_drop", skill: "listening", tags: ["listening.color-and-write"], difficulty: "medium" },
    "rw-p1": { paper: "reading-writing", canonicalPartType: "movers.rw.definition-matching", taskType: "fill_blank", skill: "vocabulary", tags: ["vocabulary.definition-matching"], difficulty: "easy" },
    "rw-p2": { paper: "reading-writing", canonicalPartType: "movers.rw.dialogue-mcq", taskType: "mcq", skill: "communication", tags: ["communication.dialogue-completion"], difficulty: "medium" },
    "rw-p3": { paper: "reading-writing", canonicalPartType: "movers.rw.story-cloze", taskType: "mixed", skill: "reading", tags: ["reading.cloze", "reading.story-completion"], difficulty: "medium" },
    "rw-p4": { paper: "reading-writing", canonicalPartType: "movers.rw.vocabulary-cloze", taskType: "mcq", skill: "reading", tags: ["reading.cloze", "grammar"], difficulty: "medium" },
    "rw-p5": { paper: "reading-writing", canonicalPartType: "movers.rw.story-completion", taskType: "fill_blank", skill: "reading", tags: ["reading.story-completion", "reading.comprehension"], difficulty: "hard" },
    "rw-p6": { paper: "reading-writing", canonicalPartType: "movers.rw.guided-picture-writing", taskType: "fill_blank", skill: "writing", tags: ["writing.guided-response"], difficulty: "hard" },
  },
  flyers: {
    "l-p1": { paper: "listening", canonicalPartType: "flyers.listening.picture-matching", taskType: "image_pin_matching", skill: "listening", tags: ["listening.picture-matching"], difficulty: "medium" },
    "l-p2": { paper: "listening", canonicalPartType: "flyers.listening.note-completion", taskType: "fill_blank", skill: "listening", tags: ["listening.note-completion"], difficulty: "medium" },
    "l-p3": { paper: "listening", canonicalPartType: "flyers.listening.multiple-matching", taskType: "mcq", skill: "listening", tags: ["listening.multiple-matching"], difficulty: "medium" },
    "l-p4": { paper: "listening", canonicalPartType: "flyers.listening.picture-mcq", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "medium" },
    "l-p5": { paper: "listening", canonicalPartType: "flyers.listening.color-and-write", taskType: "image_color_drop", skill: "listening", tags: ["listening.color-and-write"], difficulty: "hard" },
    "rw-p1": { paper: "reading-writing", canonicalPartType: "flyers.rw.definition-matching", taskType: "fill_blank", skill: "vocabulary", tags: ["vocabulary.definition-matching"], difficulty: "medium" },
    "rw-p2": { paper: "reading-writing", canonicalPartType: "flyers.rw.dialogue-completion", taskType: "mcq", skill: "communication", tags: ["communication.dialogue-completion"], difficulty: "medium" },
    "rw-p3": { paper: "reading-writing", canonicalPartType: "flyers.rw.story-cloze", taskType: "mixed", skill: "reading", tags: ["reading.cloze", "reading.story-completion"], difficulty: "medium" },
    "rw-p4": { paper: "reading-writing", canonicalPartType: "flyers.rw.grammar-cloze", taskType: "mcq", skill: "reading", tags: ["reading.cloze", "grammar"], difficulty: "medium" },
    "rw-p5": { paper: "reading-writing", canonicalPartType: "flyers.rw.story-completion", taskType: "fill_blank", skill: "reading", tags: ["reading.story-completion", "reading.comprehension"], difficulty: "hard" },
    "rw-p6": { paper: "reading-writing", canonicalPartType: "flyers.rw.open-cloze", taskType: "fill_blank", skill: "reading", tags: ["reading.cloze", "grammar"], difficulty: "hard" },
    "rw-p7": { paper: "reading-writing", canonicalPartType: "flyers.rw.picture-story", taskType: "fill_blank", skill: "writing", tags: ["writing.picture-story"], difficulty: "hard" },
  },
  ket: {
    "rw-p1": { paper: "reading-writing", canonicalPartType: "ket.rw.notice-sign-mcq", taskType: "mcq", skill: "reading", tags: ["reading.notice-sign", "reading.comprehension"], difficulty: "easy" },
    "rw-p2": { paper: "reading-writing", canonicalPartType: "ket.rw.multiple-matching", taskType: "mcq", skill: "reading", tags: ["reading.multiple-matching"], difficulty: "medium" },
    "rw-p3": { paper: "reading-writing", canonicalPartType: "ket.rw.reading-comprehension", taskType: "mcq", skill: "reading", tags: ["reading.comprehension"], difficulty: "medium" },
    "rw-p4": { paper: "reading-writing", canonicalPartType: "ket.rw.vocabulary-cloze", taskType: "mcq", skill: "reading", tags: ["reading.cloze", "vocabulary.lexical-choice"], difficulty: "medium" },
    "rw-p5": { paper: "reading-writing", canonicalPartType: "ket.rw.open-cloze", taskType: "fill_blank", skill: "reading", tags: ["reading.cloze", "grammar"], difficulty: "hard" },
    "rw-p6": { paper: "reading-writing", canonicalPartType: "ket.rw.short-message", taskType: "fill_blank", skill: "writing", tags: ["writing.short-message"], difficulty: "hard" },
    "rw-p7": { paper: "reading-writing", canonicalPartType: "ket.rw.picture-story", taskType: "fill_blank", skill: "writing", tags: ["writing.picture-story"], difficulty: "hard" },
    "l-p1": { paper: "listening", canonicalPartType: "ket.listening.picture-mcq", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "easy" },
    "l-p2": { paper: "listening", canonicalPartType: "ket.listening.note-completion", taskType: "fill_blank", skill: "listening", tags: ["listening.note-completion"], difficulty: "medium" },
    "l-p3": { paper: "listening", canonicalPartType: "ket.listening.long-dialogue-mcq", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "medium" },
    "l-p4": { paper: "listening", canonicalPartType: "ket.listening.short-extract-mcq", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "medium" },
    "l-p5": { paper: "listening", canonicalPartType: "ket.listening.multiple-matching", taskType: "mcq", skill: "listening", tags: ["listening.multiple-matching"], difficulty: "hard" },
  },
  pet: {
    "r-p1": { paper: "reading", canonicalPartType: "pet.reading.notice-sign-mcq", taskType: "mcq", skill: "reading", tags: ["reading.notice-sign", "reading.comprehension"], difficulty: "easy" },
    "r-p2": { paper: "reading", canonicalPartType: "pet.reading.multiple-matching", taskType: "mcq", skill: "reading", tags: ["reading.multiple-matching"], difficulty: "medium" },
    "r-p3": { paper: "reading", canonicalPartType: "pet.reading.comprehension-mcq", taskType: "mcq", skill: "reading", tags: ["reading.comprehension"], difficulty: "medium" },
    "r-p4": { paper: "reading", canonicalPartType: "pet.reading.gapped-text", taskType: "mcq", skill: "reading", tags: ["reading.comprehension"], difficulty: "hard" },
    "r-p5": { paper: "reading", canonicalPartType: "pet.reading.vocabulary-cloze", taskType: "mcq", skill: "reading", tags: ["reading.cloze", "vocabulary.lexical-choice"], difficulty: "medium" },
    "r-p6": { paper: "reading", canonicalPartType: "pet.reading.open-cloze", taskType: "fill_blank", skill: "reading", tags: ["reading.cloze", "grammar"], difficulty: "hard" },
    "w-p1": { paper: "writing", canonicalPartType: "pet.writing.email", taskType: "fill_blank", skill: "writing", tags: ["writing.short-message"], difficulty: "hard" },
    "w-p2": { paper: "writing", canonicalPartType: "pet.writing.article-story", taskType: "fill_blank", skill: "writing", tags: ["writing.guided-response"], difficulty: "hard" },
    "l-p1": { paper: "listening", canonicalPartType: "pet.listening.picture-mcq", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "easy" },
    "l-p2": { paper: "listening", canonicalPartType: "pet.listening.short-extract-mcq", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "medium" },
    "l-p3": { paper: "listening", canonicalPartType: "pet.listening.note-completion", taskType: "fill_blank", skill: "listening", tags: ["listening.note-completion"], difficulty: "medium" },
    "l-p4": { paper: "listening", canonicalPartType: "pet.listening.long-interview-mcq", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "hard" },
  },
  ielts: {
    "l-p1": { paper: "listening", canonicalPartType: "ielts.listening.part-1", taskType: "fill_blank", skill: "listening", tags: ["listening.note-completion"], difficulty: "easy" },
    "l-p2": { paper: "listening", canonicalPartType: "ielts.listening.part-2", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "medium" },
    "l-p3": { paper: "listening", canonicalPartType: "ielts.listening.part-3", taskType: "mcq", skill: "listening", tags: ["listening.multiple-choice"], difficulty: "medium" },
    "l-p4": { paper: "listening", canonicalPartType: "ielts.listening.part-4", taskType: "fill_blank", skill: "listening", tags: ["listening.note-completion"], difficulty: "hard" },
    "r-p1": { paper: "reading", canonicalPartType: "ielts.reading.passage-1", taskType: "fill_blank", skill: "reading", tags: ["reading.comprehension"], difficulty: "medium" },
    "r-p2": { paper: "reading", canonicalPartType: "ielts.reading.passage-2", taskType: "fill_blank", skill: "reading", tags: ["reading.comprehension"], difficulty: "medium" },
    "r-p3": { paper: "reading", canonicalPartType: "ielts.reading.passage-3", taskType: "fill_blank", skill: "reading", tags: ["reading.comprehension"], difficulty: "hard" },
    "w-t1": { paper: "writing", canonicalPartType: "ielts.writing.task-1", taskType: "fill_blank", skill: "writing", tags: ["writing.guided-response"], difficulty: "hard" },
    "w-t2": { paper: "writing", canonicalPartType: "ielts.writing.task-2", taskType: "fill_blank", skill: "writing", tags: ["writing.guided-response"], difficulty: "hard" },
  },
};

function classifyCertificatePart(
  qualification: CertificateLevelId,
  part: ExamPart,
): { spec: CanonicalCertSpec; auditStatus: MetadataAuditStatus; notes: string[] } {
  const mapped = CERTIFICATE_PART_MAP[qualification]?.[part.id];
  if (mapped) {
    if (isYleLevel(qualification)) {
      const yleBlockers = validateYlePartFormat(qualification, part).filter(
        (f) => f.severity === "BLOCKER",
      );
      if (yleBlockers.length > 0) {
        return {
          spec: mapped,
          auditStatus: "needs_review",
          notes: yleBlockers.map((b) => `[${b.code}] ${b.message}`),
        };
      }
    }
    return { spec: mapped, auditStatus: "classified", notes: [] };
  }

  const lowerTitle = part.title.toLowerCase();
  const isListening =
    lowerTitle.includes("listening") || part.id.toLowerCase().startsWith("l-");
  const paper: CertificateMetadataProfile["paper"] = isListening
    ? "listening"
    : "reading-writing";
  const primaryType = part.questions[0]?.type ?? "mcq";

  return {
    spec: {
      paper,
      canonicalPartType: `${qualification}.${paper}.${part.id}`,
      taskType: primaryType,
      skill: isListening ? "listening" : "reading",
      tags: [isListening ? "listening" : "reading"],
      difficulty: "unclassified",
    },
    auditStatus: "needs_review",
    notes: [`No canonical mapping for ${qualification}/${part.id}; defaulted to atomic.`],
  };
}

/**
 * Retroactively tags an entire ExamData into PaperModuleRecords, PartModuleRecords,
 * and QuestionBankRecords without mutating or duplicating the source JSON.
 */
export function tagExam(
  exam: ExamData,
  origin: SourceOrigin = "bundled",
): {
  sourceHash: string;
  paperModules: PaperModuleRecord[];
  modules: PartModuleRecord[];
  questions: QuestionBankRecord[];
} {
  const sourceHash = computeExamSourceHash(exam);
  const category = "certificate" as const;
  const qualification = exam.level as CertificateLevelId;

  const listeningParts = exam.parts.filter((part) => isListeningOrAudioPart(part));
  const listeningPaperModuleId =
    listeningParts.length > 0
      ? `${exam.level}:${exam.id}:paper:listening`
      : null;

  const paperModules: PaperModuleRecord[] = [];
  const modules: PartModuleRecord[] = [];
  const questions: QuestionBankRecord[] = [];
  const listeningPartModules: PartModuleRecord[] = [];

  for (const part of exam.parts) {
    const moduleId = `${exam.level}:${exam.id}:${part.id}`;
    const layout = resolvePartLayout(part);
    const questionTypes = [...new Set(part.questions.map((q) => q.type))];
    const totalPoints = part.questions.reduce(
      (sum, q) => sum + questionPointCount(q),
      0,
    );
    const isListening = isListeningOrAudioPart(part);
    const instructionFingerprint = fingerprintInstruction(part.instruction);

    const { spec, auditStatus: baseStatus, notes: baseNotes } =
      classifyCertificatePart(qualification, part);
    const { valid: partTags } = validateControlledTags(spec.tags);

    const partMedia = collectMediaDependencies(
      exam,
      part,
      listeningParts,
      "part",
    );
    const dependencyScope: DependencyScope = isListening ? "paper" : "part";
    const paperModuleId = isListening ? listeningPaperModuleId : null;

    const notes = [...baseNotes];
    let auditStatus: MetadataAuditStatus = baseStatus;
    if (isListening && partMedia.audioDependencyType === "uncertain") {
      auditStatus = "needs_review";
      notes.push(
        "Listening part has missing or uncertain audio; locked to paper-level atomicity.",
      );
    }

    // Certificate parts with shared audio, scenes, passages, or book spreads stay atomic.
    const compositionMode: CompositionMode = "atomic";
    const certProfile: CertificateMetadataProfile = {
      profile: "certificate",
      category: "certificate",
      qualification,
      paper: spec.paper,
      canonicalPartType: spec.canonicalPartType,
      taskType: spec.taskType,
      difficulty: spec.difficulty,
      compositionMode,
      blueprintCompatibility: [spec.canonicalPartType],
    };

    const modRecord: PartModuleRecord = {
      moduleId,
      source: {
        origin,
        level: exam.level,
        examId: exam.id,
        partId: part.id,
        sourceHash,
      },
      category,
      level: exam.level,
      title: part.title,
      instructionFingerprint,
      layout,
      optionStyle: part.optionStyle ?? null,
      questionTypes,
      questionCount: part.questions.length,
      totalPoints,
      compositionMode,
      dependencyScope,
      paperModuleId,
      compatibilityKey: null,
      mediaDependencies: partMedia,
      taxonomyTags: partTags,
      profile: certProfile,
      auditStatus,
      auditNotes: notes,
    };
    modules.push(modRecord);
    if (isListening) {
      listeningPartModules.push(modRecord);
    }

    for (const question of part.questions) {
      const qMedia = collectMediaDependencies(
        exam,
        part,
        listeningParts,
        "part",
        question,
      );
      questions.push({
        bankId: `${moduleId}:${question.id}`,
        moduleId,
        source: {
          origin,
          level: exam.level,
          examId: exam.id,
          partId: part.id,
          questionId: question.id,
          sourceHash,
        },
        category,
        level: exam.level,
        questionType: question.type,
        points: questionPointCount(question),
        compositionMode,
        dependencyScope,
        paperModuleId,
        compatibilityKey: null,
        mediaDependencies: qMedia,
        skill: spec.skill,
        taxonomyTags: partTags,
        difficulty: spec.difficulty,
        profile: certProfile,
        auditStatus,
        auditNotes: notes,
      });
    }
  }

  // Register complete Listening paper as one indivisible paper-level dependency bundle.
  if (listeningPaperModuleId && listeningPartModules.length > 0) {
    const audioPaths = [
      ...new Set(
        listeningPartModules.flatMap((m) => m.mediaDependencies.audioPaths),
      ),
    ];
    const imagePaths = [
      ...new Set(
        listeningPartModules.flatMap((m) => m.mediaDependencies.imagePaths),
      ),
    ];
    const tagSet = new Set<string>(
      listeningPartModules.flatMap((m) => m.taxonomyTags),
    );
    const audioStartOffsets = listeningParts.map((p) => ({
      partId: p.id,
      audioStartSec: typeof p.audioStartSec === "number" ? p.audioStartSec : null,
    }));

    const sharedAudioPath =
      exam.audioPath ?? (audioPaths.length === 1 ? audioPaths[0] : null);
    const hasUncertain = listeningPartModules.some(
      (m) => m.mediaDependencies.audioDependencyType === "uncertain",
    );
    const hasCrossPart = listeningPartModules.some(
      (m) => m.mediaDependencies.audioDependencyType === "cross-part",
    );
    const paperAudioType: AudioDependencyType = hasUncertain
      ? "uncertain"
      : hasCrossPart
        ? "cross-part"
        : exam.audioPath
          ? "exam-shared"
          : audioPaths.length === 1 && listeningPartModules.length > 1
            ? "paper-shared"
            : "part-local";

    const paperAuditStatus: MetadataAuditStatus = listeningPartModules.some(
      (m) => m.auditStatus === "needs_review",
    )
      ? "needs_review"
      : "classified";

    paperModules.push({
      paperModuleId: listeningPaperModuleId,
      source: {
        origin,
        level: exam.level,
        examId: exam.id,
        partId: "paper:listening",
        sourceHash,
      },
      category,
      level: exam.level,
      paper: "listening",
      canonicalPaperType: `${exam.level}.listening.full-paper`,
      partIds: listeningParts.map((p) => p.id),
      partModuleIds: listeningPartModules.map((m) => m.moduleId),
      canonicalPartTypes: listeningPartModules.map((m) =>
        m.profile.profile === "certificate"
          ? m.profile.canonicalPartType
          : m.moduleId,
      ),
      partCount: listeningPartModules.length,
      questionCount: listeningPartModules.reduce(
        (sum, m) => sum + m.questionCount,
        0,
      ),
      totalPoints: listeningPartModules.reduce(
        (sum, m) => sum + m.totalPoints,
        0,
      ),
      sharedAudioPath,
      audioStartOffsets,
      dependencyScope: "paper",
      mediaDependencies: {
        audioPaths,
        imagePaths,
        hasPassage: listeningPartModules.some((m) => m.mediaDependencies.hasPassage),
        hasCoordinates: listeningPartModules.some(
          (m) => m.mediaDependencies.hasCoordinates,
        ),
        hasSpread: listeningPartModules.some((m) =>
          Boolean(m.mediaDependencies.hasSpread),
        ),
        dependencyBundleKey: listeningPaperModuleId,
        dependencyScope: "paper",
        audioDependencyType: paperAudioType,
        audioStartSec: audioStartOffsets[0]?.audioStartSec ?? null,
        independentPartVerified: false,
      },
      taxonomyTags: [...tagSet],
      auditStatus: paperAuditStatus,
      auditNotes: listeningPartModules.flatMap((m) => m.auditNotes),
    });
  }

  return { sourceHash, paperModules, modules, questions };
}
