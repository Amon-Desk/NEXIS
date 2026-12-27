"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { getBrowserExamNavigationController } from "@/lib/examNavigation";

/**
 * Registers an open overlay (image lightbox, submit dialog, question navigator,
 * leave dialog) on the shared LIFO Back-button stack so pressing browser/system
 * Back closes the overlay instead of exiting the exam.
 */
export function useOverlayBackHandler(
  open: boolean,
  onClose: () => void,
): void {
  const id = useId();
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const controller = getBrowserExamNavigationController();
    if (!controller) return;

    controller.pushOverlay({
      id,
      onClose: () => onCloseRef.current(),
    });

    return () => {
      controller.removeOverlay(id);
    };
  }, [open, id]);
}

/**
 * Protects an active exam session against accidental browser/system Back and
 * tab close/refresh (`beforeunload`).
 *
 * - `beforeunload` is active while `examActive` OR `submissionInFlight`.
 * - Browser Back guard is active while `examActive`; when Back is pressed with
 *   no overlay open, `onAttemptLeave` is invoked to display a confirmation.
 */
export function useExamLeaveGuard(options: {
  examActive: boolean;
  submissionInFlight?: boolean;
  onAttemptLeave: () => void;
}): { confirmLeave: () => void } {
  const { examActive, submissionInFlight = false, onAttemptLeave } = options;
  const router = useRouter();
  const onAttemptLeaveRef = useRef(onAttemptLeave);
  useEffect(() => {
    onAttemptLeaveRef.current = onAttemptLeave;
  });

  // Warn on tab close, refresh, or address-bar navigation during active exam
  // or while a submission request is in flight.
  useEffect(() => {
    if (!examActive && !submissionInFlight) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [examActive, submissionInFlight]);

  // Arm the single Back-button sentinel while the exam is running.
  useEffect(() => {
    if (!examActive) return;
    const controller = getBrowserExamNavigationController();
    if (!controller) return;

    // Defer one frame so any initial `router.replace` (e.g. Simulacrum `?attempt=`)
    // completes before we attach the sentinel to the current URL.
    const frame = window.requestAnimationFrame(() => {
      controller.armExamGuard(() => onAttemptLeaveRef.current());
    });

    return () => {
      window.cancelAnimationFrame(frame);
      controller.disarmExamGuard({ cleanSentinel: false });
    };
  }, [examActive]);

  const confirmLeave = useCallback(() => {
    getBrowserExamNavigationController()?.confirmLeave(() => {
      router.push("/");
    });
  }, [router]);

  return { confirmLeave };
}

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function getOnlineServerSnapshot(): boolean {
  return true;
}

/** Tracks browser online/offline status for non-intrusive exam banners. */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getOnlineServerSnapshot,
  );
}

const TAB_LOCK_PREFIX = "nexis:tab_lock:";

/**
 * Detects when another browser tab opens the same active exam/attempt so the
 * student is warned before concurrent tabs overwrite each other's draft.
 */
export function useConcurrentTabGuard(lockKey: string | null): {
  conflictDetected: boolean;
  claimTab: () => void;
} {
  const tabIdRef = useRef<string | null>(null);
  const [conflictKey, setConflictKey] = useState<string | null>(null);

  const getTabId = useCallback(() => {
    if (!tabIdRef.current) {
      tabIdRef.current = `tab_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    }
    return tabIdRef.current;
  }, []);

  const writeLock = useCallback(
    (key: string, tabId: string) => {
      try {
        window.localStorage.setItem(
          `${TAB_LOCK_PREFIX}${key}`,
          JSON.stringify({ tabId, at: Date.now() }),
        );
      } catch {
        // Ignore blocked storage.
      }
    },
    [],
  );

  useEffect(() => {
    if (!lockKey) return;

    const tabId = getTabId();
    const storageKey = `${TAB_LOCK_PREFIX}${lockKey}`;
    writeLock(lockKey, tabId);

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== storageKey || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as { tabId?: string };
        if (parsed.tabId && parsed.tabId !== tabId) {
          setConflictKey(lockKey);
        }
      } catch {
        // Ignore malformed lock values.
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as { tabId?: string };
          if (parsed.tabId === tabId) {
            window.localStorage.removeItem(storageKey);
          }
        }
      } catch {
        // Ignore blocked storage.
      }
    };
  }, [lockKey, getTabId, writeLock]);

  const claimTab = useCallback(() => {
    if (!lockKey) return;
    writeLock(lockKey, getTabId());
    setConflictKey(null);
  }, [lockKey, getTabId, writeLock]);

  return {
    conflictDetected: Boolean(lockKey && conflictKey === lockKey),
    claimTab,
  };
}
