import { isNonEmptyString } from "@/lib/examValidateCommon";
import { validateColorQuestion } from "@/lib/examValidateColor";
import { validatePinQuestion } from "@/lib/examValidatePin";
import type { ExamData } from "@/types/exam";

/** Validates the coordinate-based question types of an exam. */
export function validateExamQuestions(exam: ExamData): string[] {
  const errors: string[] = [];

  exam.parts.forEach((part, partIndex) => {
    const partLabel = isNonEmptyString(part?.id)
      ? `Part "${part.id}"`
      : `Part #${partIndex + 1}`;
    const questions = Array.isArray(part?.questions) ? part.questions : [];
    questions.forEach((question, questionIndex) => {
      if (
        question?.type !== "image_pin_matching" &&
        question?.type !== "image_color_drop"
      ) {
        return;
      }
      const where = `${partLabel} question #${questionIndex + 1} (${question.type})`;
      if (!isNonEmptyString(question.imagePath) && !isNonEmptyString(part?.imagePath)) {
        errors.push(`${where}: needs an imagePath (on the question or its part)`);
      }
      if (question.type === "image_pin_matching") {
        errors.push(...validatePinQuestion(question, where));
      } else {
        errors.push(...validateColorQuestion(question, where));
      }
    });
  });

  return errors;
}
