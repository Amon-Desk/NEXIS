"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  isCertificateLevelId,
  isExamCategory,
  isSchoolGrade,
  isSchoolSemester,
} from "@/lib/category";
import type {
  CertificateLevelId,
  ExamCategory,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";

const STORAGE_KEY = "nexis:category-nav:v1";

export interface CategoryNavState {
  category: ExamCategory;
  certificateLevel: CertificateLevelId;
  grade: SchoolGrade;
  semester: SchoolSemester;
  /** True once the user has explicitly persisted a choice. */
  persisted: boolean;
}

const DEFAULT_STATE: CategoryNavState = Object.freeze({
  category: "certificate",
  certificateLevel: "movers",
  grade: 1,
  semester: 1,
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
    raw = window.localStorage.getItem(STORAGE_KEY);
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
      category: isExamCategory(parsed.category)
        ? parsed.category
        : DEFAULT_STATE.category,
      certificateLevel: isCertificateLevelId(parsed.certificateLevel)
        ? parsed.certificateLevel
        : DEFAULT_STATE.certificateLevel,
      grade: isSchoolGrade(parsed.grade) ? parsed.grade : DEFAULT_STATE.grade,
      semester: isSchoolSemester(parsed.semester)
        ? parsed.semester
        : DEFAULT_STATE.semester,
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
    if (event.key === STORAGE_KEY) listener();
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
    category: next.category,
    certificateLevel: next.certificateLevel,
    grade: next.grade,
    semester: next.semester,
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
  category: ExamCategory;
  certificateLevel: CertificateLevelId;
  grade: SchoolGrade;
  semester: SchoolSemester;
  persisted: boolean;
  setCategory: (category: ExamCategory) => void;
  setCertificateLevel: (level: CertificateLevelId) => void;
  setGrade: (grade: SchoolGrade) => void;
  setSemester: (semester: SchoolSemester) => void;
}

const CategoryNavContext = createContext<CategoryNavContextValue | null>(null);

/**
 * Shared navigation context for Hub and Studio backed by `useSyncExternalStore`
 * + `localStorage` so switching between Certificate / School (and level / grade
 * / semester) stays synchronized across both views with zero layout shift.
 */
export function CategoryProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  const setCategory = useCallback((category: ExamCategory) => {
    const current = getClientSnapshot();
    if (current.category === category && current.persisted) return;
    persistState({ ...current, category, persisted: true });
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

  const setGrade = useCallback((grade: SchoolGrade) => {
    const current = getClientSnapshot();
    if (current.grade === grade && current.persisted) return;
    persistState({ ...current, grade, persisted: true });
  }, []);

  const setSemester = useCallback((semester: SchoolSemester) => {
    const current = getClientSnapshot();
    if (current.semester === semester && current.persisted) return;
    persistState({ ...current, semester, persisted: true });
  }, []);

  const value = useMemo<CategoryNavContextValue>(
    () => ({
      category: state.category,
      certificateLevel: state.certificateLevel,
      grade: state.grade,
      semester: state.semester,
      persisted: state.persisted,
      setCategory,
      setCertificateLevel,
      setGrade,
      setSemester,
    }),
    [state, setCategory, setCertificateLevel, setGrade, setSemester],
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
