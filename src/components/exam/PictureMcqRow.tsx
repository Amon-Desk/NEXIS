"use client";

import { focusRingClass } from "@/components/ui/styles";
import { cleanStem } from "@/lib/questionText";
import CroppedImage from "./CroppedImage";
import type { ChoiceRowProps } from "./rowTypes";
import { numberClass, optionIdleClass, stemClass } from "./sheetStyles";

const LETTERS = "ABCDEF";

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

/**
 * Picture multiple choice: the book strip stays inline as a thumbnail, and the
 * answer is a single row of big A/B/C buttons under it.
 */
export default function PictureMcqRow({
  question,
  ordinal,
  value,
  onChange,
  media,
}: ChoiceRowProps) {
  // Text-only sections still use the A/B/C strip, so the option text stands in
  // for the missing picture. A shared page keeps the strip picture-only.
  const hasPicture = Boolean(media.path) || Boolean(media.sharedPage);

  return (
    <li className="space-y-2.5 px-3 py-3 sm:px-4">
      <div className="flex items-start gap-2.5">
        <span className={numberClass}>{ordinal}</span>
        <p className={`${stemClass} pt-0.5`}>{cleanStem(question.prompt)}</p>
      </div>

      {media.path && (
        <CroppedImage
          path={media.path}
          alt={`Picture strip for question ${ordinal}`}
          crop={media.crop}
          naturalSize={media.size}
          zoomable={media.zoomable}
          zoomTrigger="image"
          className="w-full"
        />
      )}

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {question.options.map((option, index) => {
          const selected = value === option.id;
          const letter = LETTERS[index] ?? `${index + 1}`;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              aria-label={
                hasPicture
                  ? `Picture ${letter}`
                  : `${letter}: ${option.text || option.id}`
              }
              onClick={() => onChange(selected ? "" : option.id)}
              className={`inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border-2 text-lg font-bold transition active:translate-y-px sm:min-h-[54px] ${focusRingClass} ${
                selected
                  ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                  : optionIdleClass
              }`}
            >
              <span>{letter}</span>
              {selected && <CheckIcon />}
              {!hasPicture && option.text && (
                <span className="text-sm font-medium text-zinc-200">
                  {option.text}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </li>
  );
}
