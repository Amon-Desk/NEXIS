import type { RowMedia } from "@/lib/partLayout";
import type { McqQuestion, Question } from "@/types/exam";

export type { RowMedia };

/** Props shared by every choice row of the answer sheet. */
export interface ChoiceRowProps {
  question: McqQuestion;
  ordinal: number;
  value: string;
  onChange: (value: string) => void;
  media: RowMedia;
}

/** Props shared by every written row of the answer sheet. */
export interface WrittenRowProps {
  question: Question;
  ordinal: number;
  value: string;
  onChange: (value: string) => void;
  media: RowMedia;
}
