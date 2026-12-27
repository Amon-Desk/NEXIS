/**
 * Pure, testable state controller for exam overlay back-stack and active-exam
 * leave protection.
 *
 * Key browser invariants (Chromium History Manipulation Intervention + Next.js 16):
 * 1. Never call `pushState` inside a `popstate` listener: Chrome ignores or
 *    skips history entries pushed without user activation, and Next.js's own
 *    `popstate` handler can overwrite state.
 * 2. Push one exam-guard sentinel when entering the active exam, and push one
 *    overlay entry when a user opens an overlay (user-activated gesture).
 * 3. When Back closes an overlay, the browser lands cleanly on the underlying
 *    overlay or exam sentinel with zero `pushState` calls needed.
 * 4. When Back is pressed with no overlays open, the browser pops the exam
 *    sentinel and opens LeaveExamDialog; clicking "Continue exam" (user gesture)
 *    re-arms the sentinel, while clicking "Leave exam" performs a single Back.
 * 5. Preserves existing Next.js App Router `window.history.state` fields and
 *    uses native `History.prototype.pushState` / `replaceState` to avoid
 *    Next.js router interception.
 */

export const NEXIS_SENTINEL_KEY = "__nexisSentinel";
export const NEXIS_OVERLAY_KEY = "__nexisOverlay";
export type SentinelKind = "exam";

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

function asStateObj(state: unknown): Record<string, unknown> {
  return typeof state === "object" && state !== null
    ? { ...(state as Record<string, unknown>) }
    : {};
}

function readSentinel(state: unknown): SentinelKind | null {
  if (typeof state !== "object" || state === null) return null;
  return (state as Record<string, unknown>)[NEXIS_SENTINEL_KEY] === "exam"
    ? "exam"
    : null;
}

function readOverlayId(state: unknown): string | null {
  if (typeof state !== "object" || state === null) return null;
  const val = (state as Record<string, unknown>)[NEXIS_OVERLAY_KEY];
  return typeof val === "string" && val.length > 0 ? val : null;
}

export class ExamNavigationController {
  private overlays: OverlayEntry[] = [];
  private examGuardCallback: (() => void) | null = null;
  private pendingProgrammaticBacks = 0;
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

  private pushExamSentinel(): void {
    if (readSentinel(this.env.history.state) === "exam") return;
    const next = asStateObj(this.env.history.state);
    delete next[NEXIS_OVERLAY_KEY];
    next[NEXIS_SENTINEL_KEY] = "exam";
    this.env.history.pushState(next, "", this.env.getHref());
  }

  /** Arms (or re-arms after cancelling leave) the active-exam Back guard. */
  armExamGuard(onAttemptLeave: () => void): void {
    this.leaving = false;
    this.examGuardCallback = onAttemptLeave;
    this.pushExamSentinel();
  }

  /** Re-arms the exam sentinel after the student clicks "Continue exam". */
  rearmExamGuard(): void {
    if (!this.examGuardCallback || this.leaving) return;
    this.pushExamSentinel();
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
      this.pendingProgrammaticBacks += 1;
      this.env.history.back();
    }
  }

  /** Registers an active overlay (LIFO) with its own user-activated history entry. */
  pushOverlay(entry: OverlayEntry): void {
    this.overlays = this.overlays.filter((item) => item.id !== entry.id);
    this.overlays.push(entry);

    const next = asStateObj(this.env.history.state);
    delete next[NEXIS_SENTINEL_KEY];
    next[NEXIS_OVERLAY_KEY] = entry.id;

    // If a Close button just queued an async history.back() and the user
    // immediately opened another overlay before popstate fired, absorb that
    // pending back and replace in place instead of racing pushState + back.
    if (this.pendingProgrammaticBacks > 0) {
      this.pendingProgrammaticBacks -= 1;
      this.env.history.replaceState(next, "", this.env.getHref());
      return;
    }

    this.env.history.pushState(next, "", this.env.getHref());
  }

  /** Unregisters an overlay closed via UI (Close button, Escape, backdrop). */
  removeOverlay(id: string): void {
    const existed = this.overlays.some((item) => item.id === id);
    if (!existed) return;
    this.overlays = this.overlays.filter((item) => item.id !== id);

    if (!this.leaving && readOverlayId(this.env.history.state) === id) {
      this.pendingProgrammaticBacks += 1;
      this.env.history.back();
    }
  }

  /** Handles `window.addEventListener("popstate", ...)`. Never calls pushState. */
  handlePopState(): "suppressed" | "closed_overlay" | "prompt_leave" | "passthrough" {
    if (this.pendingProgrammaticBacks > 0) {
      this.pendingProgrammaticBacks -= 1;
      return "suppressed";
    }
    if (this.leaving) {
      return "passthrough";
    }

    if (this.overlays.length > 0) {
      const top = this.overlays.pop()!;
      top.onClose();
      return "closed_overlay";
    }

    if (this.examGuardCallback) {
      this.examGuardCallback();
      return "prompt_leave";
    }

    return "passthrough";
  }

  /** Executes a user-confirmed exam exit without getting stuck on any sentinel. */
  confirmLeave(fallbackOverride?: () => void): void {
    const hadSentinel = readSentinel(this.env.history.state) === "exam";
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
    // Use native History.prototype methods so Next.js 16's patched pushState
    // cannot strip our sentinel/overlay markers or trigger unwanted transitions.
    const nativeHistory: HistoryLike = {
      get state() {
        return window.history.state;
      },
      get length() {
        return window.history.length;
      },
      pushState(data, unused, url) {
        History.prototype.pushState.call(window.history, data, unused, url);
      },
      replaceState(data, unused, url) {
        History.prototype.replaceState.call(window.history, data, unused, url);
      },
      back() {
        window.history.back();
      },
      go(delta) {
        window.history.go(delta);
      },
    };

    browserSingleton = new ExamNavigationController({
      history: nativeHistory,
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
