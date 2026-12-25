"use client";

import {
  swissCompactInputClass,
  swissLabelClass,
} from "@/components/ui/swissStyles";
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
        <fieldset className="space-y-1.5">
          <legend className={swissLabelClass}>Màu được chấp nhận</legend>
          <div className="flex flex-wrap gap-1.5">
            {question.palette.map((entry) => {
              const checked = (zone.acceptedColors ?? []).includes(entry.id);
              return (
                <label
                  key={entry.id}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-[2px] border px-2 py-1 text-xs transition-colors duration-150 ${
                    checked
                      ? "border-hub-accent bg-hub-accent/10 text-hub-text"
                      : "border-hub-border text-hub-muted hover:text-hub-text"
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
                    className="h-3.5 w-3.5 accent-hub-accent"
                  />
                  <span
                    aria-hidden
                    className="h-3 w-3 rounded-[1px] border border-black/40"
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
        <label className="block space-y-1">
          <span className={swissLabelClass}>
            Từ được chấp nhận (cách nhau bằng dấu phẩy)
          </span>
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
            placeholder="vd. apples, apple"
            className={swissCompactInputClass}
          />
        </label>
      )}

      {isExample && (
        <div className="grid gap-2 sm:grid-cols-2">
          {needsColor && (
            <label className="block space-y-1">
              <span className={swissLabelClass}>Màu ví dụ</span>
              <select
                value={zone.exampleColor ?? ""}
                onChange={(event) =>
                  patch({ exampleColor: event.target.value || undefined })
                }
                className={swissCompactInputClass}
              >
                <option value="">(không chọn)</option>
                {question.palette.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {needsText && (
            <label className="block space-y-1">
              <span className={swissLabelClass}>Từ ví dụ</span>
              <input
                value={zone.exampleText ?? ""}
                onChange={(event) =>
                  patch({ exampleText: event.target.value || undefined })
                }
                placeholder="vd. apples"
                className={swissCompactInputClass}
              />
            </label>
          )}
        </div>
      )}
    </>
  );
}
