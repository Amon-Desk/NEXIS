"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { isCertificateLevelId, isWorkspaceMode } from "@/lib/category";
import type { CertificateLevelId, WorkspaceMode } from "@/types/exam";

const STORAGE_KEY = "nexis:workspace-nav:v2";
const LEGACY_STORAGE_KEY = "nexis:category-nav:v1";

export interface CategoryNavState {
  mode: WorkspaceMode;
  certificateLevel: CertificateLevelId;
  /** True once the user has explicitly persisted a choice. */
  persisted: boolean;
}

const DEFAULT_STATE: CategoryNavState = Object.freeze({
  mode: "exam",
  certificateLevel: "movers",
  persisted: false,
});

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedSnapshot: CategoryNavState = DEFAULT_STATE;

function emitChange() {
  for (const listener of listeners) listener();
}

function getServerSnapshot(): CategoryNavState {
  return DEFAULT_STATE;
}

function getClientSnapshot(): CategoryNavState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  let raw: string | null = null;
  try {
    raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
  } catch {
    return DEFAULT_STATE;
  }

  if (raw === cachedRaw) return cachedSnapshot;
  cachedRaw = raw;

  if (!raw) {
    cachedSnapshot = DEFAULT_STATE;
    return cachedSnapshot;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<CategoryNavState>;
    cachedSnapshot = {
      mode: isWorkspaceMode(parsed.mode) ? parsed.mode : DEFAULT_STATE.mode,
      certificateLevel: isCertificateLevelId(parsed.certificateLevel)
        ? parsed.certificateLevel
        : DEFAULT_STATE.certificateLevel,
      persisted: true,
    };
  } catch {
    cachedSnapshot = DEFAULT_STATE;
  }
  return cachedSnapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === LEGACY_STORAGE_KEY) {
      listener();
    }
  }
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function persistState(next: CategoryNavState): void {
  const payload = JSON.stringify({
    mode: next.mode,
    certificateLevel: next.certificateLevel,
  });
  cachedRaw = payload;
  cachedSnapshot = { ...next, persisted: true };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, payload);
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }
  emitChange();
}

export interface CategoryNavContextValue {
  mode: WorkspaceMode;
  certificateLevel: CertificateLevelId;
  persisted: boolean;
  setMode: (mode: WorkspaceMode) => void;
  setCertificateLevel: (level: CertificateLevelId) => void;
}

const CategoryNavContext = createContext<CategoryNavContextValue | null>(null);

/**
 * Shared navigation context for Hub and Studio backed by `useSyncExternalStore`
 * + `localStorage` so switching between Assessment (`exam`) and Vocabulary
 * (`vocabulary`) preserves the active certificate level across both views.
 */
export function CategoryProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  const setMode = useCallback((mode: WorkspaceMode) => {
    const current = getClientSnapshot();
    if (current.mode === mode && current.persisted) return;
    persistState({ ...current, mode, persisted: true });
  }, []);

  const setCertificateLevel = useCallback(
    (certificateLevel: CertificateLevelId) => {
      const current = getClientSnapshot();
      if (current.certificateLevel === certificateLevel && current.persisted) {
        return;
      }
      persistState({ ...current, certificateLevel, persisted: true });
    },
    [],
  );

  const value = useMemo<CategoryNavContextValue>(
    () => ({
      mode: state.mode,
      certificateLevel: state.certificateLevel,
      persisted: state.persisted,
      setMode,
      setCertificateLevel,
    }),
    [state, setMode, setCertificateLevel],
  );

  return (
    <CategoryNavContext.Provider value={value}>
      {children}
    </CategoryNavContext.Provider>
  );
}

export function useCategoryNav(): CategoryNavContextValue {
  const ctx = useContext(CategoryNavContext);
  if (!ctx) {
    throw new Error("useCategoryNav must be used inside <CategoryProvider>.");
  }
  return ctx;
}
