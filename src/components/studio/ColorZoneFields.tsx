"use client";

import { inputClass } from "@/components/ui/styles";
import { clampPercent, clampRect } from "@/lib/coords";
import type {
  ColorZoneKind,
  ImageColorDropQuestion,
  ImageColorZone,
} from "@/types/exam";
import ColorZoneAnswerFields from "./ColorZoneAnswerFields";
import PercentField from "./PercentField";

interface ColorZoneFieldsProps {
  question: ImageColorDropQuestion;
  zone: ImageColorZone;
  index: number;
  onChange: (zone: ImageColorZone) => void;
}

/** Rect, kind and answer settings for the selected colour-drop zone. */
export default function ColorZoneFields({
  question,
  zone,
  index,
  onChange,
}: ColorZoneFieldsProps) {
  const isDistractor = Boolean(zone.isDistractor);
  const isExample = Boolean(zone.isExample);

  function patch(next: Partial<ImageColorZone>) {
    onChange({ ...zone, ...next });
  }

  function changeKind(kind: ColorZoneKind) {
    if (isDistractor && kind !== "color") return;
    patch({ kind });
  }

  function setDistractor(checked: boolean) {
    patch(
      checked
        ? { isDistractor: true, isExample: false, kind: "color" }
        : { isDistractor: undefined },
    );
  }

  function setExample(checked: boolean) {
    patch(
      checked
        ? { isExample: true, isDistractor: undefined }
        : { isExample: undefined, exampleColor: undefined, exampleText: undefined },
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-zinc-800 p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-zinc-100">
          Zone {index + 1} · {zone.id}
        </span>
        {isExample && (
          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 uppercase">
            Example
          </span>
        )}
        {isDistractor && (
          <span className="rounded bg-rose-400/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300 uppercase">
            Distractor
          </span>
        )}
      </div>

      <div className="grid grid-cols-4 gap-2">
        <PercentField
          label="X %"
          value={zone.x}
          onChange={(x) => patch({ x: clampPercent(x) })}
        />
        <PercentField
          label="Y %"
          value={zone.y}
          onChange={(y) => patch({ y: clampPercent(y) })}
        />
        <PercentField
          label="W %"
          value={zone.w}
          onChange={(w) => onChange({ ...zone, ...clampRect({ ...zone, w }) })}
        />
        <PercentField
          label="H %"
          value={zone.h}
          onChange={(h) => onChange({ ...zone, ...clampRect({ ...zone, h }) })}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs font-medium text-zinc-300">
          Kind
          <select
            value={zone.kind}
            onChange={(event) =>
              changeKind(event.target.value as ColorZoneKind)
            }
            disabled={isDistractor}
            className={`${inputClass} min-h-[36px] w-28 px-2 py-1.5 text-xs`}
          >
            <option value="color">color</option>
            <option value="text">text</option>
            <option value="both">both</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={isExample}
            onChange={(event) => setExample(event.target.checked)}
            className="h-4 w-4 accent-emerald-500"
          />
          Example
        </label>
        <label className="flex items-center gap-1.5 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={isDistractor}
            onChange={(event) => setDistractor(event.target.checked)}
            className="h-4 w-4 accent-rose-500"
          />
          Distractor (colour zones only)
        </label>
      </div>

      {isDistractor ? (
        <p className="text-xs text-zinc-500">
          Decoy zone: students see a normal colour zone, but it is never
          scored and needs no accepted answer.
        </p>
      ) : (
        <ColorZoneAnswerFields question={question} zone={zone} onChange={onChange} />
      )}

      <label className="block text-xs font-medium text-zinc-400">
        Note (shown in review)
        <input
          value={zone.note ?? ""}
          onChange={(event) => patch({ note: event.target.value || undefined })}
          placeholder="e.g. the dog in the garden"
          className={`${inputClass} mt-1 min-h-[36px] px-2 py-1.5 text-xs`}
        />
      </label>
    </div>
  );
}
