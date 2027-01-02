"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type HubThemeId = "nordic" | "vice" | "matrix" | "cloud9" | "kitsune";
export type HubColorMode = "light" | "dark";

export const DEFAULT_HUB_THEME: HubThemeId = "nordic";
export const DEFAULT_DARK_THEME: HubThemeId = "nordic";
export const DEFAULT_LIGHT_THEME: HubThemeId = "cloud9";

export const HUB_THEME_STORAGE_KEY = "nexis.hub.theme";
export const HUB_LAST_DARK_KEY = "nexis.hub.lastDarkTheme";
export const HUB_LAST_LIGHT_KEY = "nexis.hub.lastLightTheme";
export const HUB_MATRIX_UNLOCKED_KEY = "nexis.hub.matrixUnlocked";

export const DARK_THEMES: readonly HubThemeId[] = ["nordic", "vice", "matrix"];
export const LIGHT_THEMES: readonly HubThemeId[] = ["cloud9", "kitsune"];
const VALID_THEMES: readonly HubThemeId[] = [
  ...DARK_THEMES,
  ...LIGHT_THEMES,
];

export function isHubTheme(
  value: string | null | undefined,
): value is HubThemeId {
  return (
    value !== null &&
    value !== undefined &&
    (VALID_THEMES as readonly string[]).includes(value)
  );
}

export function getThemeColorMode(theme: HubThemeId): HubColorMode {
  return (LIGHT_THEMES as readonly string[]).includes(theme) ? "light" : "dark";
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

function readStoredModeTheme(mode: HubColorMode): HubThemeId {
  if (typeof window === "undefined") {
    return mode === "light" ? DEFAULT_LIGHT_THEME : DEFAULT_DARK_THEME;
  }
  const key = mode === "light" ? HUB_LAST_LIGHT_KEY : HUB_LAST_DARK_KEY;
  try {
    const raw = window.localStorage.getItem(key);
    if (isHubTheme(raw) && getThemeColorMode(raw) === mode) return raw;
  } catch {
    // Ignore storage read errors.
  }
  return mode === "light" ? DEFAULT_LIGHT_THEME : DEFAULT_DARK_THEME;
}

function persistTheme(next: HubThemeId): void {
  cachedRaw = next;
  cachedTheme = next;
  const mode = getThemeColorMode(next);
  if (typeof window !== "undefined") {
    document.documentElement.dataset.hubTheme = next;
    document.documentElement.dataset.colorMode = mode;
    try {
      window.localStorage.setItem(HUB_THEME_STORAGE_KEY, next);
      window.localStorage.setItem(
        mode === "light" ? HUB_LAST_LIGHT_KEY : HUB_LAST_DARK_KEY,
        next,
      );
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
  scenicMode: boolean;
  setScenicMode: (next: boolean) => void;
  toggleScenicMode: () => void;
}

const HubThemeContext = createContext<HubThemeContextValue | null>(null);

export function HubThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const colorMode = getThemeColorMode(theme);
  const [scenicMode, setScenicMode] = useState(false);

  // Sync active theme & its authentic light/dark mode onto <html> so Hub,
  // Exam, Review, and Studio shells all share the theme seamlessly.
  useEffect(() => {
    document.documentElement.dataset.hubTheme = theme;
    document.documentElement.dataset.colorMode = colorMode;
  }, [theme, colorMode]);

  const setTheme = useCallback((next: HubThemeId) => {
    if (!isHubTheme(next)) return;
    if (getClientSnapshot() === next && cachedRaw === next) return;
    persistTheme(next);
  }, []);

  const setColorMode = useCallback((nextMode: HubColorMode) => {
    const current = getClientSnapshot();
    if (getThemeColorMode(current) === nextMode) return;
    persistTheme(readStoredModeTheme(nextMode));
  }, []);

  const toggleColorMode = useCallback(() => {
    const currentMode = getThemeColorMode(getClientSnapshot());
    const nextMode: HubColorMode = currentMode === "dark" ? "light" : "dark";
    persistTheme(readStoredModeTheme(nextMode));
  }, []);

  const toggleScenicMode = useCallback(() => {
    setScenicMode((prev) => !prev);
  }, []);

  const value = useMemo<HubThemeContextValue>(
    () => ({
      theme,
      setTheme,
      colorMode,
      setColorMode,
      toggleColorMode,
      scenicMode,
      setScenicMode,
      toggleScenicMode,
    }),
    [
      theme,
      setTheme,
      colorMode,
      setColorMode,
      toggleColorMode,
      scenicMode,
      toggleScenicMode,
    ],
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
