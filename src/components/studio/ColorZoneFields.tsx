"use client";

import {
  swissCompactInputClass,
  swissLabelClass,
  swissSubPanelClass,
  swissTagDangerClass,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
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
    <div className={`${swissSubPanelClass} space-y-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs tracking-[0.06em] text-hub-text uppercase">
          Vùng {index + 1} · {zone.id}
        </span>
        {isExample && <span className={swissTagWarnClass}>Ví dụ</span>}
        {isDistractor && <span className={swissTagDangerClass}>Nhiễu</span>}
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
        <label className="flex items-center gap-2">
          <span className={swissLabelClass}>Kiểu</span>
          <select
            value={zone.kind}
            onChange={(event) =>
              changeKind(event.target.value as ColorZoneKind)
            }
            disabled={isDistractor}
            className={`${swissCompactInputClass} w-24`}
          >
            <option value="color">màu</option>
            <option value="text">chữ</option>
            <option value="both">cả hai</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-hub-muted">
          <input
            type="checkbox"
            checked={isExample}
            onChange={(event) => setExample(event.target.checked)}
            className="h-4 w-4 accent-hub-accent"
          />
          Ví dụ
        </label>
        <label className="flex items-center gap-1.5 text-xs text-hub-muted">
          <input
            type="checkbox"
            checked={isDistractor}
            onChange={(event) => setDistractor(event.target.checked)}
            className="h-4 w-4 accent-rose-500"
          />
          Nhiễu (chỉ vùng màu)
        </label>
      </div>

      {isDistractor ? (
        <p className="text-xs text-hub-muted">
          Vùng nhiễu: học sinh vẫn thấy như một vùng màu bình thường, nhưng vùng
          này không được chấm và không cần đáp án.
        </p>
      ) : (
        <ColorZoneAnswerFields question={question} zone={zone} onChange={onChange} />
      )}

      <label className="block space-y-1">
        <span className={swissLabelClass}>Ghi chú (hiện khi xem lại)</span>
        <input
          value={zone.note ?? ""}
          onChange={(event) => patch({ note: event.target.value || undefined })}
          placeholder="vd. con chó trong sân"
          className={swissCompactInputClass}
        />
      </label>
    </div>
  );
}
