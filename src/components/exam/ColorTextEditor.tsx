"use client";

import type { FormEvent } from "react";
import {
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import ExamTextInput from "./ExamTextInput";

interface ColorTextEditorProps {
  inputId: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}

/** Typing bar shown below the picture while a text zone is being edited. */
export default function ColorTextEditor({
  inputId,
  label,
  value,
  onChange,
  onSubmit,
  onClose,
}: ColorTextEditorProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-2 rounded-lg border border-emerald-500/40 bg-zinc-950/80 p-3"
    >
      <label htmlFor={inputId} className="block text-sm font-medium text-zinc-200">
        {label} — type the word you hear
      </label>
      <div className="flex flex-wrap gap-2">
        <ExamTextInput
          id={inputId}
          autoFocus
          value={value}
          onValueChange={onChange}
          advanceOnEnter={false}
          placeholder="Type one English word"
          autoCapitalize="off"
          boxClassName={`${inputClass} min-w-0 flex-1`}
        />
        <button type="submit" className={primaryButtonClass}>
          Save
        </button>
        <button type="button" onClick={onClose} className={secondaryButtonClass}>
          Close
        </button>
      </div>
    </form>
  );
}
