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
import {
  DEFAULT_HUB_LOCALE,
  getHubDictionary,
  HUB_LOCALE_STORAGE_KEY,
  isHubLocale,
  type HubDictionary,
  type HubLocale,
} from "@/lib/i18n";

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined = undefined;
let cachedLocale: HubLocale = DEFAULT_HUB_LOCALE;

function emitChange() {
  for (const listener of listeners) listener();
}

/** SSR snapshot is always English so first-time visitors always receive English. */
function getServerSnapshot(): HubLocale {
  return DEFAULT_HUB_LOCALE;
}

/**
 * Reads ONLY the explicit user preference in localStorage.
 * Never infers locale from `navigator.language`, OS language, or geolocation.
 */
function getClientSnapshot(): HubLocale {
  if (typeof window === "undefined") return DEFAULT_HUB_LOCALE;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(HUB_LOCALE_STORAGE_KEY);
  } catch {
    return DEFAULT_HUB_LOCALE;
  }
  if (raw === cachedRaw) return cachedLocale;
  cachedRaw = raw;
  cachedLocale = isHubLocale(raw) ? raw : DEFAULT_HUB_LOCALE;
  return cachedLocale;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  function onStorage(event: StorageEvent) {
    if (event.key === HUB_LOCALE_STORAGE_KEY) {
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

function persistLocale(next: HubLocale): void {
  cachedRaw = next;
  cachedLocale = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(HUB_LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore blocked storage / quota errors.
    }
  }
  emitChange();
}

export interface LocaleContextValue {
  locale: HubLocale;
  setLocale: (locale: HubLocale) => void;
  t: HubDictionary;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  // Sync `<html lang="...">` whenever the active student locale changes.
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: HubLocale) => {
    if (!isHubLocale(next)) return;
    if (getClientSnapshot() === next && cachedRaw === next) return;
    persistLocale(next);
  }, []);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale,
      t: getHubDictionary(locale),
    }),
    [locale, setLocale],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale must be used inside <LocaleProvider>.");
  }
  return ctx;
}
