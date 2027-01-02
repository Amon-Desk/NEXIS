"use client";

import type { ComponentType, ReactNode } from "react";
import {
  FillBlankRow,
  LetteredChoiceRow,
  LetterStripRow,
  MatchingRow,
  PictureMcqRow,
  SelectChoiceRow,
  TickCrossRow,
  ToggleRow,
  UnscrambleRow,
  YesNoRow,
} from "@/components/exam/AnswerRows";
import { BookThumb } from "@/components/exam/BookMedia";
import { resolveMcqOptionId } from "@/lib/answers";
import { isPinAnswerMap } from "@/lib/imageScoring";
import { cleanStem } from "@/lib/questionText";
import type { RowMedia } from "@/lib/partLayout";
import type {
  McqQuestion,
  OptionStyle,
  Question,
  UserAnswer,
} from "@/types/exam";
import LongFormWritingRow from "./LongFormWritingRow";

/**
 * Row Widget Registry
 *
 * Every answer-sheet row is resolved through this registry, so custom buttons,
 * drag-and-drop tasks or new question styles can be added under
 * `src/components/exam/widgets/` and registered here without touching core
 * exam logic. Widgets read optional JSON config from `ui`.
 */

export interface RowWidgetProps {
  question: Question;
  ordinal: number;
  value: UserAnswer | undefined;
  onChange: (value: UserAnswer) => void;
  media: RowMedia;
  ui?: Record<string, unknown>;
  /** Optional inline flag control for compact single-row widgets. */
  flagControl?: ReactNode;
  /** Option usage counts across sibling matching rows in the active part. */
  usedOptionCounts?: ReadonlyMap<string, number>;
  /** Option ids consumed by the printed Example in the active part. */
  exampleUsed?: ReadonlySet<string>;
  /** Option ids crossed out via right-click Answer Eliminator. */
  eliminatedOptions?: ReadonlySet<string>;
  /** Toggles strikethrough elimination for one option id. */
  onToggleEliminate?: (optionId: string) => void;
}

export type RowWidgetComponent = ComponentType<RowWidgetProps>;

/** Labels of a true/false row when the question declares none. */
const TRUE_FALSE_LABELS: [string, string] = ["True", "False"];

/** String answers of the built-in text/choice rows; other shapes read empty. */
function textValue(value: UserAnswer | undefined): string {
  return typeof value === "string" ? value : "";
}

/** Resolves stored MCQ answers (including legacy text answers) to option ids. */
function mcqValue(
  question: McqQuestion,
  value: UserAnswer | undefined,
): string {
  return resolveMcqOptionId(question, value) ?? textValue(value);
}

/* -------------------------------------------------------------------------
 * Built-in adapters: thin wrappers around the existing row renderers
 * ---------------------------------------------------------------------- */

function PictureMcqWidget({
  question,
  ordinal,
  value,
  onChange,
  media,
  flagControl,
  eliminatedOptions,
  onToggleEliminate,
}: RowWidgetProps) {
  if (question.type !== "mcq") return null;
  return (
    <PictureMcqRow
      question={question}
      ordinal={ordinal}
      value={mcqValue(question, value)}
      onChange={onChange}
      media={media}
      flagControl={flagControl}
      eliminatedOptions={eliminatedOptions}
      onToggleEliminate={onToggleEliminate}
    />
  );
}

function TickCrossWidget({
  question,
  ordinal,
  value,
  onChange,
  media,
  flagControl,
}: RowWidgetProps) {
  if (question.type !== "mcq") return null;
  return (
    <TickCrossRow
      question={question}
      ordinal={ordinal}
      value={mcqValue(question, value)}
      onChange={onChange}
      media={media}
      flagControl={flagControl}
    />
  );
}

function YesNoWidget({
  question,
  ordinal,
  value,
  onChange,
  media,
  flagControl,
}: RowWidgetProps) {
  if (question.type !== "mcq") return null;
  return (
    <YesNoRow
      question={question}
      ordinal={ordinal}
      value={mcqValue(question, value)}
      onChange={onChange}
      media={media}
      flagControl={flagControl}
    />
  );
}

/** True when all options are compact single-letter choices (e.g. A–H matching). */
function isShortLetterMatching(question: McqQuestion): boolean {
  if (question.options.length < 5 || question.options.length > 10) return false;
  return question.options.every((opt) => {
    const idOk = /^[a-j]$/i.test(opt.id);
    const trimmed = (opt.text || "").trim();
    const textOk = trimmed.length === 0 || trimmed.length <= 2;
    return idOk && textOk;
  });
}

/** Default multiple choice: 1-tap letter strip for A–H matching, dropdown for long text lists, else A/B/C rows. */
function McqChoiceWidget({
  question,
  ordinal,
  value,
  onChange,
  media,
  flagControl,
  usedOptionCounts,
  exampleUsed,
  eliminatedOptions,
  onToggleEliminate,
}: RowWidgetProps) {
  if (question.type !== "mcq") return null;
  const props = {
    question,
    ordinal,
    value: mcqValue(question, value),
    onChange,
    media,
    flagControl,
    usedOptionCounts,
    exampleUsed,
    eliminatedOptions,
    onToggleEliminate,
  };
  if (isShortLetterMatching(question)) return <LetterStripRow {...props} />;
  if (question.options.length > 4) return <SelectChoiceRow {...props} />;
  return <LetteredChoiceRow {...props} />;
}

function TrueFalseWidget({
  question,
  ordinal,
  value,
  onChange,
  media,
  flagControl,
}: RowWidgetProps) {
  if (question.type !== "true_false") return null;
  const labels = question.labels ?? TRUE_FALSE_LABELS;
  return (
    <ToggleRow
      ordinal={ordinal}
      stem={cleanStem(question.prompt)}
      value={textValue(value)}
      onChange={onChange}
      flagControl={flagControl}
      thumb={
        media.path ? (
          <BookThumb
            path={media.path}
            size={media.size}
            ordinal={ordinal}
            zoomable={media.zoomable}
          />
        ) : undefined
      }
      options={[
        { id: "true", label: labels[0], ariaLabel: labels[0] },
        { id: "false", label: labels[1], ariaLabel: labels[1] },
      ]}
    />
  );
}

function UnscrambleWidget({
  question,
  ordinal,
  value,
  onChange,
  media,
}: RowWidgetProps) {
  return (
    <UnscrambleRow
      question={question}
      ordinal={ordinal}
      value={textValue(value)}
      onChange={onChange}
      media={media}
    />
  );
}

function FillBlankWidget({
  question,
  ordinal,
  value,
  onChange,
  media,
  flagControl,
}: RowWidgetProps) {
  return (
    <FillBlankRow
      question={question}
      ordinal={ordinal}
      value={textValue(value)}
      onChange={onChange}
      media={media}
      flagControl={flagControl}
    />
  );
}

function MatchingWidget({ question, ordinal, value, onChange }: RowWidgetProps) {
  if (question.type !== "matching") return null;
  return (
    <MatchingRow
      question={question}
      ordinal={ordinal}
      value={isPinAnswerMap(value) ? value : {}}
      onChange={onChange}
    />
  );
}

/* -------------------------------------------------------------------------
 * Registry
 * ---------------------------------------------------------------------- */

const rowWidgets = new Map<string, RowWidgetComponent>();

/** Registers (or replaces) the widget of a `type` or `type:style` key. */
export function registerRowWidget(
  key: string,
  widget: RowWidgetComponent,
): void {
  rowWidgets.set(key, widget);
}

/**
 * Widget of a row: `${question.type}:${style}` wins when a style is set, else
 * the plain `question.type` default. Returns null when nothing is registered.
 */
export function resolveRowWidget(
  question: Question,
  style?: OptionStyle,
): RowWidgetComponent | null {
  if (style !== undefined && style !== "") {
    const styled = rowWidgets.get(`${question.type}:${style}`);
    if (styled) return styled;
  }
  return rowWidgets.get(question.type) ?? null;
}

registerRowWidget("mcq:abc_horizontal", PictureMcqWidget);
registerRowWidget("mcq:tick_cross_right", TickCrossWidget);
registerRowWidget("mcq:yes_no_toggle", YesNoWidget);
registerRowWidget("mcq", McqChoiceWidget);
registerRowWidget("true_false", TrueFalseWidget);
registerRowWidget("fill_blank:unscramble_side", UnscrambleWidget);
registerRowWidget("fill_blank:long_form_writing", LongFormWritingRow);
registerRowWidget("fill_blank", FillBlankWidget);
registerRowWidget("matching", MatchingWidget);
