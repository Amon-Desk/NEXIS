"use client";

import { useState } from "react";
import ColorZoneEditorPanel from "@/components/studio/ColorZoneEditorPanel";
import CoordinateCanvas from "@/components/studio/CoordinateCanvas";
import ExamFileTree from "@/components/studio/ExamFileTree";
import PinEditorPanel from "@/components/studio/PinEditorPanel";
import StudioSaveConfirmModal from "@/components/studio/StudioSaveConfirmModal";
import { useCoordinateEditor } from "@/components/studio/useCoordinateEditor";
import SlideButton from "@/components/ui/SlideButton";
import {
  swissCardClass,
  swissFocusRing,
  swissTagWarnClass,
} from "@/components/ui/swissStyles";
import type { PercentRect } from "@/lib/coords";
import { movePin, updateZoneRect } from "@/lib/examEdit";
import type { ExamFileSummary } from "@/lib/studioClient";

interface StudioCoordinateEditorProps {
  /** Exams matching the active Studio category/scope. */
  scopedExams?: ExamFileSummary[];
}

/** Teacher Studio panel for editing image pins and colour zones of an exam. */
export default function StudioCoordinateEditor({
  scopedExams,
}: StudioCoordinateEditorProps) {
  const editor = useCoordinateEditor(scopedExams);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const { exam, activeEntry, replaceQuestion } = editor;
  const question = activeEntry?.question ?? null;
  const partIndex = activeEntry ? Number(activeEntry.key.split(":")[0]) : -1;
  const partImage =
    exam && partIndex >= 0 ? exam.parts[partIndex]?.imagePath : undefined;
  // Raw path of the picture; `CoordinateCanvas` resolves it for display.
  const imagePath = question ? (question.imagePath ?? partImage) : undefined;

  function handleMovePin(id: string, x: number, y: number) {
    if (!question || question.type !== "image_pin_matching") return;
    replaceQuestion(movePin(question, id, x, y));
  }

  function handleZoneRect(id: string, rect: PercentRect) {
    if (!question || question.type !== "image_color_drop") return;
    replaceQuestion(updateZoneRect(question, id, rect));
  }

  /** Runs the save for the confirm modal, which reports the outcome itself. */
  async function handleConfirmSave() {
    return editor.save();
  }

  return (
    <section className={`${swissCardClass} space-y-4`}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight text-hub-text">
          Chỉnh toạ độ
        </h2>
        <p className="text-sm text-hub-muted">
          Chỉnh điểm gắn nhãn (image_pin_matching) và vùng tô màu
          (image_color_drop). Giá trị là phần trăm so với ảnh, gốc ở góc trên
          bên trái (x sang phải, y xuống dưới).
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="space-y-3">
          {editor.listLoading ? (
            <p className="text-sm text-hub-muted">Đang tải danh sách đề…</p>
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
            <span className={swissTagWarnClass}>Chưa lưu thay đổi</span>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          {editor.loadingExam && (
            <p className="text-sm text-hub-muted">Đang tải đề…</p>
          )}
          {editor.loadError && (
            <p role="alert" className="text-sm font-medium text-rose-400">
              {editor.loadError}
            </p>
          )}

          {exam && !editor.loadingExam && !editor.loadError && !activeEntry && (
            <p className="text-sm text-hub-muted">
              Đề này chưa có câu hỏi image_pin_matching hay image_color_drop nào.
            </p>
          )}

          {exam && activeEntry && question && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {editor.entries.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => editor.selectQuestion(entry.key)}
                      className={`min-h-[32px] rounded-[2px] border px-3 py-1.5 font-mono text-[11px] tracking-[0.08em] uppercase transition-colors duration-150 ${swissFocusRing} ${
                        entry.key === activeEntry.key
                          ? "border-hub-accent bg-hub-accent/10 text-hub-text"
                          : "border-hub-border text-hub-muted hover:border-hub-accent hover:text-hub-text"
                      }`}
                    >
                      {entry.label}
                    </button>
                  ))}
                </div>

                {question.type === "image_color_drop" && (
                  <div
                    role="group"
                    aria-label="Loại vùng mới khi nhấp ảnh"
                    className="flex items-center gap-1"
                  >
                    <span className="font-mono text-[10px] tracking-[0.08em] text-hub-muted uppercase">
                      Tạo mới:
                    </span>
                    {(
                      [
                        { id: "color", label: "Vùng màu" },
                        { id: "text", label: "Vùng chữ" },
                        { id: "both", label: "Cả hai" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={editor.newZoneKind === opt.id}
                        onClick={() => editor.setNewZoneKind(opt.id)}
                        className={`min-h-[28px] rounded-[2px] border px-2 py-1 font-mono text-[10px] tracking-[0.08em] uppercase transition-colors ${swissFocusRing} ${
                          editor.newZoneKind === opt.id
                            ? "border-hub-accent bg-hub-accent/15 text-hub-accent"
                            : "border-hub-border text-hub-muted hover:text-hub-text"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div>
                  {imagePath ? (
                    <CoordinateCanvas
                      imagePath={imagePath}
                      question={question}
                      selectedId={editor.selectedMarkerId}
                      onSelect={editor.selectMarker}
                      onAddAt={editor.addAt}
                      onMovePin={handleMovePin}
                      onMoveZone={handleZoneRect}
                      onResizeZone={handleZoneRect}
                    />
                  ) : (
                    <p className="rounded-[2px] border border-dashed border-hub-border p-6 text-center text-sm text-hub-muted">
                      Không tìm thấy ảnh (hãy đặt imagePath ở câu hỏi hoặc ở phần
                      thi).
                    </p>
                  )}
                </div>

                <div className="max-h-[70vh] overflow-y-auto pr-1">
                  {question.type === "image_pin_matching" ? (
                    <PinEditorPanel
                      question={question}
                      selectedId={editor.selectedMarkerId}
                      onSelect={editor.selectMarker}
                      onReplace={replaceQuestion}
                    />
                  ) : (
                    <ColorZoneEditorPanel
                      question={question}
                      selectedId={editor.selectedMarkerId}
                      onSelect={editor.selectMarker}
                      onReplace={replaceQuestion}
                    />
                  )}
                </div>
              </div>

              {editor.issues.length > 0 && (
                <ul className="space-y-1 rounded-[2px] border border-rose-500/40 bg-rose-500/5 p-3 text-xs text-rose-300">
                  {editor.issues.slice(0, 5).map((issue) => (
                    <li key={issue}>• {issue}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <SlideButton
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  disabled={
                    !editor.dirty || editor.saving || editor.issues.length > 0
                  }
                  arrow="none"
                >
                  {editor.saving ? "Đang lưu…" : "Lưu thay đổi"}
                </SlideButton>
                <SlideButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void editor.saveDraft()}
                  disabled={!editor.dirty || editor.saving}
                  arrow="none"
                >
                  Lưu nháp
                </SlideButton>
                <SlideButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={editor.reset}
                  disabled={!editor.dirty || editor.saving}
                  arrow="none"
                >
                  Hoàn tác
                </SlideButton>
                <SlideButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={editor.copyJson}
                  arrow="none"
                >
                  Sao chép JSON
                </SlideButton>
              </div>
            </>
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