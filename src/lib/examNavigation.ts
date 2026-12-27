/**
 * Pure, testable state controller for exam overlay back-stack and active-exam
 * leave protection.
 *
 * Guarantees:
 * 1. Browser/system Back closes the top-most active overlay (ImageZoomModal,
 *    SubmitCheckDialog, QuestionNavigator, LeaveExamDialog) before ever leaving
 *    the exam.
 * 2. When no overlay is open during an active exam, Back intercepts once and
 *    prompts the student with a leave confirmation instead of exiting silently.
 * 3. Uses a single sentinel history entry so repeated image viewing never
 *    pollutes browser history or causes rapid open/close race conditions.
 * 4. Preserves existing Next.js App Router `window.history.state` fields.
 */

export const NEXIS_SENTINEL_KEY = "__nexisSentinel";
export type SentinelKind = "exam" | "overlay";

export interface OverlayEntry {
  id: string;
  onClose: () => void;
}

export interface HistoryLike {
  readonly state: unknown;
  readonly length: number;
  pushState(data: unknown, unused: string, url?: string | URL | null): void;
  replaceState(data: unknown, unused: string, url?: string | URL | null): void;
  back(): void;
  go(delta?: number): void;
}

export interface NavigationControllerEnv {
  history: HistoryLike;
  getHref: () => string;
  navigateFallback: () => void;
}

function readSentinel(state: unknown): SentinelKind | null {
  if (typeof state !== "object" || state === null) return null;
  const val = (state as Record<string, unknown>)[NEXIS_SENTINEL_KEY];
  return val === "exam" || val === "overlay" ? val : null;
}

function withSentinel(
  currentState: unknown,
  kind: SentinelKind,
): Record<string, unknown> {
  const base =
    typeof currentState === "object" && currentState !== null
      ? (currentState as Record<string, unknown>)
      : {};
  return { ...base, [NEXIS_SENTINEL_KEY]: kind };
}

export class ExamNavigationController {
  private overlays: OverlayEntry[] = [];
  private examGuardCallback: (() => void) | null = null;
  private suppressNextPopstate = false;
  private leaving = false;
  private env: NavigationControllerEnv;

  constructor(env: NavigationControllerEnv) {
    this.env = env;
  }

  get overlayCount(): number {
    return this.overlays.length;
  }

  get isExamGuarded(): boolean {
    return this.examGuardCallback !== null;
  }

  private ensureSentinel(kind: SentinelKind): void {
    const current = readSentinel(this.env.history.state);
    if (current === kind) return;
    if (current !== null) {
      // Upgrade/downgrade sentinel in place without adding a second entry.
      this.env.history.replaceState(
        withSentinel(this.env.history.state, kind),
        "",
        this.env.getHref(),
      );
      return;
    }
    this.env.history.pushState(
      withSentinel(this.env.history.state, kind),
      "",
      this.env.getHref(),
    );
  }

  /** Arms the active-exam Back guard (while `phase === "active"`). */
  armExamGuard(onAttemptLeave: () => void): void {
    this.leaving = false;
    this.examGuardCallback = onAttemptLeave;
    this.ensureSentinel("exam");
  }

  /** Disarms the active-exam Back guard (e.g. on submit or unmount). */
  disarmExamGuard(options?: { cleanSentinel?: boolean }): void {
    this.examGuardCallback = null;
    if (this.leaving) return;
    if (
      options?.cleanSentinel &&
      this.overlays.length === 0 &&
      readSentinel(this.env.history.state) === "exam"
    ) {
      this.suppressNextPopstate = true;
      this.env.history.back();
    }
  }

  /** Registers an active overlay (LIFO). */
  pushOverlay(entry: OverlayEntry): void {
    this.overlays = this.overlays.filter((item) => item.id !== entry.id);
    this.overlays.push(entry);
    this.ensureSentinel(this.examGuardCallback ? "exam" : "overlay");
  }

  /** Unregisters an overlay closed via UI (Close button, Escape, backdrop). */
  removeOverlay(id: string): void {
    const existed = this.overlays.some((item) => item.id === id);
    if (!existed) return;
    this.overlays = this.overlays.filter((item) => item.id !== id);

    // If no exam guard and no remaining overlays, clean up the standalone
    // overlay sentinel so the next Back navigates away immediately.
    if (
      !this.examGuardCallback &&
      this.overlays.length === 0 &&
      !this.leaving &&
      readSentinel(this.env.history.state) === "overlay"
    ) {
      this.suppressNextPopstate = true;
      this.env.history.back();
    }
  }

  /** Handles `window.addEventListener("popstate", ...)`. */
  handlePopState(): "suppressed" | "closed_overlay" | "prompt_leave" | "passthrough" {
    if (this.suppressNextPopstate) {
      this.suppressNextPopstate = false;
      return "suppressed";
    }
    if (this.leaving) {
      return "passthrough";
    }

    if (this.overlays.length > 0) {
      const top = this.overlays.pop()!;
      // Re-arm sentinel if exam guard is active or another overlay remains.
      if (this.examGuardCallback || this.overlays.length > 0) {
        this.ensureSentinel(this.examGuardCallback ? "exam" : "overlay");
      }
      top.onClose();
      return "closed_overlay";
    }

    if (this.examGuardCallback) {
      // Re-arm sentinel so pressing Back again cancels LeaveExamDialog rather
      // than silently exiting, then notify the exam shell to confirm leaving.
      this.ensureSentinel("exam");
      this.examGuardCallback();
      return "prompt_leave";
    }

    return "passthrough";
  }

  /** Executes a user-confirmed exam exit without getting stuck on the sentinel. */
  confirmLeave(fallbackOverride?: () => void): void {
    const hadSentinel = readSentinel(this.env.history.state) !== null;
    this.leaving = true;
    this.overlays = [];
    this.examGuardCallback = null;

    if (hadSentinel && this.env.history.length > 2) {
      this.env.history.go(-2);
    } else if (!hadSentinel && this.env.history.length > 1) {
      this.env.history.back();
    } else if (fallbackOverride) {
      fallbackOverride();
    } else {
      this.env.navigateFallback();
    }
  }
}

let browserSingleton: ExamNavigationController | null = null;
let popstateBound = false;

export function getBrowserExamNavigationController(): ExamNavigationController | null {
  if (typeof window === "undefined") return null;
  if (!browserSingleton) {
    browserSingleton = new ExamNavigationController({
      history: window.history,
      getHref: () => window.location.href,
      navigateFallback: () => {
        window.history.back();
      },
    });
  }
  if (!popstateBound) {
    popstateBound = true;
    window.addEventListener("popstate", () => {
      browserSingleton?.handlePopState();
    });
  }
  return browserSingleton;
}
