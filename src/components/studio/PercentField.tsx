"use client";

import {
  swissCompactInputClass,
  swissLabelClass,
} from "@/components/ui/swissStyles";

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
    <label className="flex flex-col gap-1">
      <span className={swissLabelClass}>{label}</span>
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
        className={`${swissCompactInputClass} font-mono tabular-nums`}
      />
    </label>
  );
}
