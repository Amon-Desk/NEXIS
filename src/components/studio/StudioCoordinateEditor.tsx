"use client";

import { useState } from "react";
import ColorZoneEditorPanel from "@/components/studio/ColorZoneEditorPanel";
import CoordinateCanvas from "@/components/studio/CoordinateCanvas";
import ExamFileTree from "@/components/studio/ExamFileTree";
import PinEditorPanel from "@/components/studio/PinEditorPanel";
import StudioSaveConfirmModal from "@/components/studio/StudioSaveConfirmModal";
import { useCoordinateEditor } from "@/components/studio/useCoordinateEditor";
import {
  cardClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/ui/styles";
import type { PercentRect } from "@/lib/coords";
import { movePin, updateZoneRect } from "@/lib/examEdit";

/** Teacher Studio panel for editing image pins and colour zones of an exam. */
export default function StudioCoordinateEditor() {
  const editor = useCoordinateEditor();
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
    <section className={`${cardClass} space-y-4 p-5 sm:p-6`}>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-zinc-100">
          Coordinate editor
        </h2>
        <p className="text-sm text-zinc-400">
          Edit picture pins (image_pin_matching) and colour zones
          (image_color_drop). Values are percentages of the picture with the
          origin at the top-left (x right, y down).
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="space-y-3">
          {editor.listLoading ? (
            <p className="text-sm text-zinc-400">Loading exam files...</p>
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
              Unsaved changes
            </span>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          {editor.loadingExam && (
            <p className="text-sm text-zinc-400">Loading exam...</p>
          )}
          {editor.loadError && (
            <p role="alert" className="text-sm font-medium text-rose-400">
              {editor.loadError}
            </p>
          )}

          {exam && !editor.loadingExam && !editor.loadError && !activeEntry && (
            <p className="text-sm text-zinc-400">
              This exam has no image_pin_matching or image_color_drop questions
              yet.
            </p>
          )}

          {exam && activeEntry && question && (
            <>
              <div className="flex flex-wrap gap-2">
                {editor.entries.map((entry) => (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => editor.selectQuestion(entry.key)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      entry.key === activeEntry.key
                        ? "border-emerald-400 bg-emerald-600/20 text-emerald-200"
                        : "border-zinc-700 text-zinc-300 hover:border-zinc-500"
                    }`}
                  >
                    {entry.label}
                  </button>
                ))}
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
                    <p className="rounded-lg border border-dashed border-zinc-700 p-6 text-center text-sm text-zinc-400">
                      No picture found (set imagePath on the question or the
                      part).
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
                <ul className="space-y-1 rounded-lg border border-rose-500/40 bg-rose-500/5 p-3 text-xs text-rose-300">
                  {editor.issues.slice(0, 5).map((issue) => (
                    <li key={issue}>• {issue}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  disabled={
                    !editor.dirty || editor.saving || editor.issues.length > 0
                  }
                  className={primaryButtonClass}
                >
                  {editor.saving ? "Saving..." : "Save changes"}
                </button>
                <button
                  type="button"
                  onClick={editor.reset}
                  disabled={!editor.dirty || editor.saving}
                  className={secondaryButtonClass}
                >
                  Revert
                </button>
                <button
                  type="button"
                  onClick={editor.copyJson}
                  className={secondaryButtonClass}
                >
                  Copy JSON
                </button>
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

