"use client";

import type { FormEvent } from "react";
import {
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";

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
        {label} — gõ từ em nghe được
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={inputId}
          autoFocus
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Nhập một từ tiếng Anh"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className={`${inputClass} min-w-0 flex-1`}
        />
        <button type="submit" className={primaryButtonClass}>
          Lưu
        </button>
        <button type="button" onClick={onClose} className={secondaryButtonClass}>
          Đóng
        </button>
      </div>
    </form>
  );
}
