"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

export type HubFeatureTab = "catalog" | "vocabulary";
export type CatalogStatusFilter = "all" | "todo" | "done";

export interface ScopeCatalogState {
  page: number;
  searchQuery: string;
  statusFilter: CatalogStatusFilter;
  audioOnly: boolean;
  selectedTag: string;
}

interface StoredHubViewState {
  activeFeature: HubFeatureTab;
  scopes: Record<string, ScopeCatalogState>;
}

const STORAGE_KEY = "nexis:hub-view:v1";

export const DEFAULT_SCOPE_CATALOG_STATE: ScopeCatalogState = Object.freeze({
  page: 1,
  searchQuery: "",
  statusFilter: "all",
  audioOnly: false,
  selectedTag: "",
});

const DEFAULT_STORED: StoredHubViewState = Object.freeze({
  activeFeature: "catalog",
  scopes: {},
});

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined = undefined;
let cachedSnapshot: StoredHubViewState = DEFAULT_STORED;

function emit() {
  for (const listener of listeners) listener();
}

function getServerSnapshot(): StoredHubViewState {
  return DEFAULT_STORED;
}

function parseScopeState(raw: unknown): ScopeCatalogState {
  if (!raw || typeof raw !== "object") return DEFAULT_SCOPE_CATALOG_STATE;
  const s = raw as Partial<ScopeCatalogState>;
  const page =
    typeof s.page === "number" && Number.isFinite(s.page) && s.page >= 1
      ? Math.trunc(s.page)
      : 1;
  const statusFilter: CatalogStatusFilter =
    s.statusFilter === "todo" || s.statusFilter === "done"
      ? s.statusFilter
      : "all";
  return {
    page,
    searchQuery: typeof s.searchQuery === "string" ? s.searchQuery : "",
    statusFilter,
    audioOnly: s.audioOnly === true,
    selectedTag: typeof s.selectedTag === "string" ? s.selectedTag : "",
  };
}

function getClientSnapshot(): StoredHubViewState {
  if (typeof window === "undefined") return DEFAULT_STORED;
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return DEFAULT_STORED;
  }
  if (raw === cachedRaw) return cachedSnapshot;
  cachedRaw = raw;
  if (!raw) {
    cachedSnapshot = DEFAULT_STORED;
    return cachedSnapshot;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StoredHubViewState>;
    const activeFeature: HubFeatureTab =
      parsed.activeFeature === "vocabulary" ? "vocabulary" : "catalog";
    const scopes: Record<string, ScopeCatalogState> = {};
    if (parsed.scopes && typeof parsed.scopes === "object") {
      for (const [key, value] of Object.entries(parsed.scopes)) {
        scopes[key] = parseScopeState(value);
      }
    }
    cachedSnapshot = { activeFeature, scopes };
  } catch {
    cachedSnapshot = DEFAULT_STORED;
  }
  return cachedSnapshot;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function writeSnapshot(next: StoredHubViewState): void {
  const raw = JSON.stringify(next);
  cachedRaw = raw;
  cachedSnapshot = next;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, raw);
    } catch {
      // Ignore blocked sessionStorage.
    }
  }
  emit();
}

/**
 * Persists HUB feature tab (`CATALOG | VOCABULARY`) and per-scope catalog page
 * and filters in `sessionStorage`, independent of locale switches.
 */
export function useHubNavigationState(scopeKey: string) {
  const snapshot = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  const scopeState = useMemo<ScopeCatalogState>(
    () => snapshot.scopes[scopeKey] ?? DEFAULT_SCOPE_CATALOG_STATE,
    [snapshot.scopes, scopeKey],
  );

  const setActiveFeature = useCallback((feature: HubFeatureTab) => {
    const current = getClientSnapshot();
    if (current.activeFeature === feature) return;
    writeSnapshot({ ...current, activeFeature: feature });
  }, []);

  const updateScope = useCallback(
    (patch: Partial<ScopeCatalogState>, resetPage: boolean) => {
      const current = getClientSnapshot();
      const prev = current.scopes[scopeKey] ?? DEFAULT_SCOPE_CATALOG_STATE;
      const nextScope: ScopeCatalogState = {
        ...prev,
        ...patch,
        ...(resetPage ? { page: 1 } : {}),
      };
      writeSnapshot({
        ...current,
        scopes: { ...current.scopes, [scopeKey]: nextScope },
      });
    },
    [scopeKey],
  );

  const setPage = useCallback(
    (page: number) => updateScope({ page: Math.max(1, Math.trunc(page)) }, false),
    [updateScope],
  );

  const setSearchQuery = useCallback(
    (searchQuery: string) => updateScope({ searchQuery }, true),
    [updateScope],
  );

  const setStatusFilter = useCallback(
    (statusFilter: CatalogStatusFilter) => updateScope({ statusFilter }, true),
    [updateScope],
  );

  const setAudioOnly = useCallback(
    (audioOnly: boolean) => updateScope({ audioOnly }, true),
    [updateScope],
  );

  const setSelectedTag = useCallback(
    (selectedTag: string) => updateScope({ selectedTag }, true),
    [updateScope],
  );

  const resetFilters = useCallback(() => {
    updateScope(
      {
        searchQuery: "",
        statusFilter: "all",
        audioOnly: false,
        selectedTag: "",
        page: 1,
      },
      true,
    );
  }, [updateScope]);

  return {
    activeFeature: snapshot.activeFeature,
    scopeState,
    setActiveFeature,
    setPage,
    setSearchQuery,
    setStatusFilter,
    setAudioOnly,
    setSelectedTag,
    resetFilters,
  };
}
