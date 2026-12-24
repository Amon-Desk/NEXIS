"use client";

import { inputClass } from "@/components/ui/styles";

interface PercentFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
}

/** Compact 0-100 percent input used by the coordinate editor panels. */
export default function PercentField({
  label,
  value,
  onChange,
}: PercentFieldProps) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-zinc-400">
      <span>{label}</span>
      <input
        type="number"
        min={0}
        max={100}
        step={0.1}
        value={value}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(next);
        }}
        className={`${inputClass} min-h-[36px] px-2 py-1.5 text-xs`}
      />
    </label>
  );
}
