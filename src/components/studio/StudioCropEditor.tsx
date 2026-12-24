"use client";

import { useState } from "react";
import CropOverlayEditor from "@/components/studio/CropOverlayEditor";
import ExamFileTree from "@/components/studio/ExamFileTree";
import StudioSaveConfirmModal from "@/components/studio/StudioSaveConfirmModal";
import {
  useCropEditor,
  type CropTarget,
} from "@/components/studio/useCropEditor";
import {
  cardClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";

/** Short Vietnamese hint for the selected crop target. */
function targetHint(target: CropTarget): string {
  const hints: string[] = [];
  if (target.scope === "part") {
    hints.push("Vùng cắt này áp dụng cho ảnh chính của phần.");
  } else if (target.needsImagePath) {
    hints.push(
      "Câu này chưa có ảnh riêng: khi lưu, ảnh của phần sẽ được gán vào imagePath của câu.",
    );
  }
  if (target.inherited) {
    hints.push(
      "Câu đang dùng vùng cắt của phần; kéo trên ảnh để tạo vùng cắt riêng.",
    );
  }
  return hints.join(" ");
}

/**
 * Teacher Studio tool that crops the main picture of any part or the picture
 * of any question. Crops are stored as `imageCrop` percentages of the original
 * image, so part 1 pin targets and part 4 colour zones stay unchanged.
 */
export default function StudioCropEditor() {
  const editor = useCropEditor();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { exam, targets, activeTarget } = editor;
  const hint = activeTarget ? targetHint(activeTarget) : "";

  function handleConfirmSave() {
    setConfirmOpen(false);
    editor.save();
  }

  return (
    <section className={`${cardClass} space-y-4 p-5 sm:p-6`}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-zinc-100">Công cụ cắt ảnh</h2>
        <p className="text-sm text-zinc-400">
          Cắt ảnh chính của phần hoặc ảnh của từng câu. Vùng cắt lưu trong
          imageCrop theo phần trăm ảnh gốc, nên toạ độ pin và vùng tô màu không
          thay đổi.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="space-y-3">
          {editor.listLoading ? (
            <p className="text-sm text-zinc-400">Đang tải danh sách đề...</p>
          ) : editor.listError ? (
            <p role="alert" className="text-sm font-medium text-rose-400">
              {editor.listError}
            </p>
          ) : (
            <ExamFileTree
              files={editor.examList}
              selectedFile={editor.selectedFile}
              onSelect={editor.loadFile}
            />
          )}
          {editor.dirty && (
            <span className="inline-flex rounded-full border border-amber-400/50 bg-amber-400/10 px-2 py-0.5 text-xs font-medium text-amber-300">
              Chưa lưu thay đổi
            </span>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          {editor.loadingExam && (
            <p className="text-sm text-zinc-400">Đang tải đề...</p>
          )}
          {editor.loadError && (
            <p role="alert" className="text-sm font-medium text-rose-400">
              {editor.loadError}
            </p>
          )}

          {exam && !editor.loadingExam && !editor.loadError && activeTarget && (
            <>
              <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
                <CropOverlayEditor
                  key={activeTarget.key}
                  imagePath={activeTarget.imagePath}
                  crop={activeTarget.crop}
                  onChange={(crop) => editor.updateCrop(activeTarget.key, crop)}
                />

                <div className="min-w-0 space-y-3">
                  <label className="block">
                    <span className={labelClass}>Chọn ảnh cần cắt</span>
                    <select
                      value={activeTarget.key}
                      onChange={(event) =>
                        editor.selectTarget(event.target.value)
                      }
                      className={`${inputClass} mt-1`}
                    >
                      {targets.map((target) => (
                        <option key={target.key} value={target.key}>
                          {target.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  {hint && <p className="text-xs text-zinc-500">{hint}</p>}

                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    <button
                      type="button"
                      onClick={() => setConfirmOpen(true)}
                      disabled={
                        !editor.dirty ||
                        editor.saving ||
                        editor.issues.length > 0
                      }
                      className={`${primaryButtonClass} w-full sm:w-auto`}
                    >
                      {editor.saving ? "Đang lưu..." : "Lưu thay đổi"}
                    </button>
                    <button
                      type="button"
                      onClick={editor.reset}
                      disabled={!editor.dirty || editor.saving}
                      className={`${secondaryButtonClass} w-full sm:w-auto`}
                    >
                      Hoàn tác
                    </button>
                    <button
                      type="button"
                      onClick={editor.copyJson}
                      className={`${secondaryButtonClass} w-full sm:w-auto`}
                    >
                      Sao chép JSON
                    </button>
                  </div>
                </div>
              </div>

              {editor.issues.length > 0 && (
                <ul className="space-y-1 rounded-lg border border-rose-500/40 bg-rose-500/5 p-3 text-xs text-rose-300">
                  {editor.issues.slice(0, 5).map((issue) => (
                    <li key={issue}>• {issue}</li>
                  ))}
                </ul>
              )}
            </>
          )}

          {exam && !editor.loadingExam && !editor.loadError && !activeTarget && (
            <p className="rounded-lg border border-dashed border-zinc-700 p-6 text-center text-sm text-zinc-400">
              Đề này chưa có ảnh nào để cắt: cần imagePath trên phần hoặc trên
              câu hỏi.
            </p>
          )}
        </div>
      </div>

      {editor.actionError && (
        <p role="alert" className="text-sm font-medium text-rose-400">
          {editor.actionError}
        </p>
      )}
      {editor.status && (
        <p role="status" className="text-sm font-medium text-emerald-400">
          {editor.status}
        </p>
      )}

      {confirmOpen && (
        <StudioSaveConfirmModal
          onConfirm={handleConfirmSave}
          onCancel={() => setConfirmOpen(false)}
        />
      )}
    </section>
  );
}
