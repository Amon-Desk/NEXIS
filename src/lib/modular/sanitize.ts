import { questionPointCount } from "@/lib/imageScoring";
import type { ExamData, Question } from "@/types/exam";

/**
 * Strips all authoritative answer keys, accepted answers, distractor flags,
 * and explanations from an ExamData payload before sending it to the client
 * for a Ranked Test session.
 *
 * Preserves:
 * - All question prompts, options, images, crops, audio, passages, layouts
 * - Pre-placed example pins and example color zones (so instructions render)
 * - Exact scorable point counts (`question.points`) for progress counters
 */
export function stripAnswerKeysForClient(exam: ExamData): ExamData {
  const cloned = JSON.parse(JSON.stringify(exam)) as ExamData;

  for (const part of cloned.parts) {
    part.questions = part.questions.map((question) => sanitizeQuestion(question));
  }

  cloned.ui = {
    ...(cloned.ui ?? {}),
    rankedSanitized: true,
  };

  return cloned;
}

function sanitizeQuestion(question: Question): Question {
  const points = questionPointCount(question);
  const base = { ...question, points };
  delete base.explanation;

  switch (base.type) {
    case "mcq":
      return {
        ...base,
        answer: "",
      };

    case "true_false":
      return {
        ...base,
        answer: "" as "true",
      };

    case "fill_blank":
      return {
        ...base,
        acceptedAnswers: [],
      };

    case "matching":
      return {
        ...base,
        answers: {},
      };

    case "image_pin_matching": {
      // Keep ONLY pre-placed example label -> target mappings so example pins
      // render on the image; strip all tested label answers.
      const exampleAnswers: Record<string, string> = {};
      for (const label of base.labels) {
        if (label.isExample && base.answers[label.id]) {
          exampleAnswers[label.id] = base.answers[label.id];
        }
      }
      return {
        ...base,
        answers: exampleAnswers,
      };
    }

    case "image_color_drop": {
      const sanitizedZones = base.zones.map((zone) => {
        const nextZone = { ...zone };
        delete nextZone.acceptedColors;
        delete nextZone.acceptedTexts;
        delete nextZone.isDistractor;
        delete nextZone.note;
        return nextZone;
      });
      return {
        ...base,
        zones: sanitizedZones,
      };
    }
  }
}
