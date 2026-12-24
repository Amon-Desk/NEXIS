"use client";

import type { InputHTMLAttributes } from "react";
import { inputClass } from "@/components/ui/styles";
import { focusNextExamInput } from "./examInputFocus";

interface ExamTextInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange"
  > {
  value: string;
  onValueChange: (value: string) => void;
  /** Enter jumps to the next gap of the section; off lets a form submit. */
  advanceOnEnter?: boolean;
  /** Replaces the default input styling (e.g. inline cloze gap boxes). */
  boxClassName?: string;
}

/**
 * Text gap input wired for exam typing: no autocorrect, no spellcheck and
 * Enter advancing to the next gap of the section.
 */
export default function ExamTextInput({
  value,
  onValueChange,
  advanceOnEnter = true,
  boxClassName,
  onKeyDown,
  className,
  ...rest
}: ExamTextInputProps) {
  return (
    <input
      {...rest}
      type="text"
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.key !== "Enter" || !advanceOnEnter) return;
        event.preventDefault();
        focusNextExamInput(event.currentTarget);
      }}
      data-exam-input=""
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      enterKeyHint="next"
      className={boxClassName ?? `${inputClass} ${className ?? ""}`.trim()}
    />
  );
}
