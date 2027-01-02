"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type HubThemeId = "nordic" | "vice" | "cloud9";

export const DEFAULT_HUB_THEME: HubThemeId = "nordic";
export const HUB_THEME_STORAGE_KEY = "nexis.hub.theme";

const VALID_THEMES: readonly HubThemeId[] = ["nordic", "vice", "cloud9"];

export function isHubTheme(value: string | null | undefined): value is HubThemeId {
  return value !== null && value !== undefined && (VALID_THEMES as readonly string[]).includes(value);
}

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined = undefined;
let cachedTheme: HubThemeId = DEFAULT_HUB_THEME;

function emitChange() {
  for (const listener of listeners) listener();
}

function getServerSnapshot(): HubThemeId {
  return DEFAULT_HUB_THEME;
}

function getClientSnapshot(): HubThemeId {
  if (typeof window === "undefined") return DEFAULT_HUB_THEME;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(HUB_THEME_STORAGE_KEY);
  } catch {
    return DEFAULT_HUB_THEME;
  }
  if (raw === cachedRaw) return cachedTheme;
  cachedRaw = raw;
  cachedTheme = isHubTheme(raw) ? raw : DEFAULT_HUB_THEME;
  return cachedTheme;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  function onStorage(event: StorageEvent) {
    if (event.key === HUB_THEME_STORAGE_KEY) {
      cachedRaw = undefined;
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

function persistTheme(next: HubThemeId): void {
  cachedRaw = next;
  cachedTheme = next;
  if (typeof window !== "undefined") {
    document.documentElement.dataset.hubTheme = next;
    try {
      window.localStorage.setItem(HUB_THEME_STORAGE_KEY, next);
    } catch {
      // Ignore blocked storage / quota errors.
    }
  }
  emitChange();
}

export interface HubThemeContextValue {
  theme: HubThemeId;
  setTheme: (theme: HubThemeId) => void;
}

const HubThemeContext = createContext<HubThemeContextValue | null>(null);

export function HubThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  // Sync active theme onto <html> so Hub, Exam, Review, and Studio shells all
  // inherit the theme palette and background texture automatically.
  useEffect(() => {
    document.documentElement.dataset.hubTheme = theme;
  }, [theme]);

  const setTheme = useCallback((next: HubThemeId) => {
    if (!isHubTheme(next)) return;
    if (getClientSnapshot() === next && cachedRaw === next) return;
    persistTheme(next);
  }, []);

  const value = useMemo<HubThemeContextValue>(
    () => ({ theme, setTheme }),
    [theme, setTheme],
  );

  return (
    <HubThemeContext.Provider value={value}>{children}</HubThemeContext.Provider>
  );
}

export function useHubTheme(): HubThemeContextValue {
  const ctx = useContext(HubThemeContext);
  if (!ctx) {
    throw new Error("useHubTheme must be used inside <HubThemeProvider>.");
  }
  return ctx;
}
