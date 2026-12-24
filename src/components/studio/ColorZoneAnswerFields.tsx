"use client";

import { inputClass } from "@/components/ui/styles";
import type { ImageColorDropQuestion, ImageColorZone } from "@/types/exam";

interface ColorZoneAnswerFieldsProps {
  question: ImageColorDropQuestion;
  zone: ImageColorZone;
  onChange: (zone: ImageColorZone) => void;
}

function toggle(list: string[] | undefined, value: string): string[] {
  const current = list ?? [];
  return current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
}

/** Accepted answers and example values of one colour-drop zone. */
export default function ColorZoneAnswerFields({
  question,
  zone,
  onChange,
}: ColorZoneAnswerFieldsProps) {
  const needsColor = zone.kind !== "text";
  const needsText = zone.kind !== "color";
  const isExample = Boolean(zone.isExample);

  function patch(next: Partial<ImageColorZone>) {
    onChange({ ...zone, ...next });
  }

  return (
    <>
      {needsColor && (
        <fieldset className="space-y-1">
          <legend className="text-xs font-medium text-zinc-400">
            Accepted colours
          </legend>
          <div className="flex flex-wrap gap-2">
            {question.palette.map((entry) => {
              const checked = (zone.acceptedColors ?? []).includes(entry.id);
              return (
                <label
                  key={entry.id}
                  className={`flex items-center gap-1.5 rounded border px-2 py-1 text-xs ${
                    checked
                      ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-200"
                      : "border-zinc-700 text-zinc-300"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      patch({
                        acceptedColors: toggle(zone.acceptedColors, entry.id),
                      })
                    }
                    className="h-3.5 w-3.5 accent-emerald-500"
                  />
                  <span
                    aria-hidden
                    className="h-3 w-3 rounded-full border border-black/40"
                    style={{ backgroundColor: entry.hex }}
                  />
                  {entry.label}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {needsText && (
        <label className="block text-xs font-medium text-zinc-400">
          Accepted words (comma separated)
          <input
            value={(zone.acceptedTexts ?? []).join(", ")}
            onChange={(event) =>
              patch({
                acceptedTexts: event.target.value
                  .split(",")
                  .map((item) => item.trim())
                  .filter((item) => item.length > 0),
              })
            }
            placeholder="e.g. apples, apple"
            className={`${inputClass} mt-1 min-h-[36px] px-2 py-1.5 text-xs`}
          />
        </label>
      )}

      {isExample && (
        <div className="grid gap-2 sm:grid-cols-2">
          {needsColor && (
            <label className="block text-xs font-medium text-zinc-400">
              Example colour
              <select
                value={zone.exampleColor ?? ""}
                onChange={(event) =>
                  patch({ exampleColor: event.target.value || undefined })
                }
                className={`${inputClass} mt-1 min-h-[36px] px-2 py-1.5 text-xs`}
              >
                <option value="">(none)</option>
                {question.palette.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {needsText && (
            <label className="block text-xs font-medium text-zinc-400">
              Example word
              <input
                value={zone.exampleText ?? ""}
                onChange={(event) =>
                  patch({ exampleText: event.target.value || undefined })
                }
                placeholder="e.g. apples"
                className={`${inputClass} mt-1 min-h-[36px] px-2 py-1.5 text-xs`}
              />
            </label>
          )}
        </div>
      )}
    </>
  );
}
