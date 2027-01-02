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
export type HubColorMode = "light" | "dark";

export const DEFAULT_HUB_THEME: HubThemeId = "nordic";
export const HUB_THEME_STORAGE_KEY = "nexis.hub.theme";
export const HUB_COLOR_MODE_STORAGE_KEY = "nexis.hub.colorMode";

const VALID_THEMES: readonly HubThemeId[] = ["nordic", "vice", "cloud9"];
const VALID_COLOR_MODES: readonly HubColorMode[] = ["light", "dark"];

export function isHubTheme(value: string | null | undefined): value is HubThemeId {
  return value !== null && value !== undefined && (VALID_THEMES as readonly string[]).includes(value);
}

export function isHubColorMode(
  value: string | null | undefined,
): value is HubColorMode {
  return (
    value !== null &&
    value !== undefined &&
    (VALID_COLOR_MODES as readonly string[]).includes(value)
  );
}

function defaultColorModeForTheme(theme: HubThemeId): HubColorMode {
  return theme === "cloud9" ? "light" : "dark";
}

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined = undefined;
let cachedTheme: HubThemeId = DEFAULT_HUB_THEME;
let cachedModeRaw: string | null | undefined = undefined;
let cachedMode: HubColorMode = "dark";

function emitChange() {
  for (const listener of listeners) listener();
}

function getServerSnapshot(): HubThemeId {
  return DEFAULT_HUB_THEME;
}

function getServerColorModeSnapshot(): HubColorMode {
  return "dark";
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

function getClientColorModeSnapshot(): HubColorMode {
  if (typeof window === "undefined") return "dark";
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(HUB_COLOR_MODE_STORAGE_KEY);
  } catch {
    return defaultColorModeForTheme(getClientSnapshot());
  }
  if (raw === cachedModeRaw && isHubColorMode(raw)) return cachedMode;
  cachedModeRaw = raw;
  cachedMode = isHubColorMode(raw)
    ? raw
    : defaultColorModeForTheme(getClientSnapshot());
  return cachedMode;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  function onStorage(event: StorageEvent) {
    if (event.key === HUB_THEME_STORAGE_KEY) {
      cachedRaw = undefined;
      listener();
    } else if (event.key === HUB_COLOR_MODE_STORAGE_KEY) {
      cachedModeRaw = undefined;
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

function persistColorMode(next: HubColorMode): void {
  cachedModeRaw = next;
  cachedMode = next;
  if (typeof window !== "undefined") {
    document.documentElement.dataset.colorMode = next;
    try {
      window.localStorage.setItem(HUB_COLOR_MODE_STORAGE_KEY, next);
    } catch {
      // Ignore blocked storage / quota errors.
    }
  }
  emitChange();
}

export interface HubThemeContextValue {
  theme: HubThemeId;
  setTheme: (theme: HubThemeId) => void;
  colorMode: HubColorMode;
  setColorMode: (mode: HubColorMode) => void;
  toggleColorMode: () => void;
}

const HubThemeContext = createContext<HubThemeContextValue | null>(null);

export function HubThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const colorMode = useSyncExternalStore(
    subscribe,
    getClientColorModeSnapshot,
    getServerColorModeSnapshot,
  );

  // Sync active theme & light/dark mode onto <html> so Hub, Exam, Review, and
  // Studio shells all inherit the theme palette and background texture.
  useEffect(() => {
    document.documentElement.dataset.hubTheme = theme;
    document.documentElement.dataset.colorMode = colorMode;
  }, [theme, colorMode]);

  const setTheme = useCallback((next: HubThemeId) => {
    if (!isHubTheme(next)) return;
    if (getClientSnapshot() === next && cachedRaw === next) return;
    persistTheme(next);
  }, []);

  const setColorMode = useCallback((next: HubColorMode) => {
    if (!isHubColorMode(next)) return;
    if (getClientColorModeSnapshot() === next && cachedModeRaw === next) return;
    persistColorMode(next);
  }, []);

  const toggleColorMode = useCallback(() => {
    const current = getClientColorModeSnapshot();
    persistColorMode(current === "dark" ? "light" : "dark");
  }, []);

  const value = useMemo<HubThemeContextValue>(
    () => ({ theme, setTheme, colorMode, setColorMode, toggleColorMode }),
    [theme, setTheme, colorMode, setColorMode, toggleColorMode],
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
