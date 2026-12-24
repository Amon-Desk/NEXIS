/** Moves focus to the next exam text input of the current answer sheet. */
export function focusNextExamInput(current: HTMLInputElement): void {
  const scope = current.closest("[data-answer-sheet]") ?? document;
  const inputs = Array.from(
    scope.querySelectorAll<HTMLInputElement>("input[data-exam-input]"),
  );
  const next = inputs[inputs.indexOf(current) + 1];
  if (!next) return;
  next.focus();
  next.scrollIntoView({ block: "nearest" });
}
