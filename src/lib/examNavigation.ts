/**
 * Pure, testable state controller for exam overlay back-stack and active-exam
 * leave protection.
 *
 * Key invariants (Chromium + React 19 StrictMode + Next.js 16):
 * 1. Never call `pushState` inside a `popstate` listener (avoids Chrome's
 *    History Manipulation Intervention skipping entries).
 * 2. Never call `history.back()` when closing an overlay via Close/Escape/
 *    backdrop or React StrictMode cleanup — async `history.back()` races with
 *    remounts and consumes the underlying exam sentinel. Instead, reuse the
 *    top entry in place via `replaceState`.
 * 3. Each user-triggered overlay open pushes a fresh user-activated history
 *    entry (reusing the same entry if StrictMode immediately remounts with the
 *    same overlay id).
 * 4. Pressing Back pops the top overlay first (LIFO); once no overlay is open,
 *    Back pops the exam sentinel and triggers LeaveExamDialog. Clicking
 *    "Continue exam" (user gesture) re-arms the sentinel; clicking "Leave exam"
 *    navigates cleanly back to Hub via the provided fallback.
 * 5. Preserves Next.js App Router `window.history.state` fields and uses native
 *    `History.prototype.pushState` / `replaceState`.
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

  /** Arms the active-exam Back guard (while `phase === "active"`). */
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
  disarmExamGuard(): void {
    this.examGuardCallback = null;
  }

  /** Registers an active overlay (LIFO) with its own user-activated history entry. */
  pushOverlay(entry: OverlayEntry): void {
    this.overlays = this.overlays.filter((item) => item.id !== entry.id);
    this.overlays.push(entry);

    const next = asStateObj(this.env.history.state);
    delete next[NEXIS_SENTINEL_KEY];
    next[NEXIS_OVERLAY_KEY] = entry.id;

    // If React StrictMode just cleaned up and immediately remounted the exact
    // same overlay id, reuse its history entry in place rather than pushing a
    // duplicate entry.
    if (readOverlayId(this.env.history.state) === entry.id) {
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

    // Never call `history.back()` here: doing so races with React StrictMode
    // remounts and rapid reopen taps. Simply downgrade the current entry's
    // state marker in place if it belongs to this overlay.
    if (!this.leaving && readOverlayId(this.env.history.state) === id) {
      const next = asStateObj(this.env.history.state);
      delete next[NEXIS_OVERLAY_KEY];
      if (this.overlays.length > 0) {
        next[NEXIS_OVERLAY_KEY] = this.overlays[this.overlays.length - 1].id;
      } else if (this.examGuardCallback) {
        next[NEXIS_SENTINEL_KEY] = "exam";
      }
      this.env.history.replaceState(next, "", this.env.getHref());
    }
  }

  /** Handles `window.addEventListener("popstate", ...)`. Never calls pushState. */
  handlePopState(): "closed_overlay" | "prompt_leave" | "passthrough" {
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

  /** Executes a user-confirmed exam exit cleanly without getting stuck on sentinels. */
  confirmLeave(navigateToHub?: () => void): void {
    this.leaving = true;
    this.overlays = [];
    this.examGuardCallback = null;

    if (navigateToHub) {
      navigateToHub();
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
