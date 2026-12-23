import { focusRingClass, secondaryButtonClass } from "@/components/ui/styles";
import type { ExamPart } from "@/types/exam";

interface PartNavProps {
  parts: ExamPart[];
  currentIndex: number;
  onSelect: (index: number) => void;
}

const tabBaseClass =
  "inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border px-4 py-2 text-sm font-medium whitespace-nowrap transition active:translate-y-px";

/** Part switcher tabs shown above the active part. */
export function PartTabs({ parts, currentIndex, onSelect }: PartNavProps) {
  return (
    <nav
      aria-label="Các phần thi"
      className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:overflow-visible sm:px-0"
    >
      <div className="flex gap-2 sm:flex-wrap">
        {parts.map((part, index) => {
          const active = index === currentIndex;
          return (
            <button
              key={part.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => onSelect(index)}
              className={`${tabBaseClass} ${focusRingClass} ${
                active
                  ? "border-emerald-500 bg-emerald-600 text-white shadow-[0_2px_0_0_#065f46]"
                  : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
              }`}
            >
              Phần {index + 1}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Previous/next part controls shown below the active part. */
export function PartPager({ parts, currentIndex, onSelect }: PartNavProps) {
  const lastIndex = Math.max(0, parts.length - 1);

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        className={`${secondaryButtonClass} flex-1`}
        disabled={currentIndex <= 0}
        onClick={() => onSelect(currentIndex - 1)}
      >
        Phần trước
      </button>
      <button
        type="button"
        className={`${secondaryButtonClass} flex-1`}
        disabled={currentIndex >= lastIndex}
        onClick={() => onSelect(currentIndex + 1)}
      >
        Phần tiếp
      </button>
    </div>
  );
}
