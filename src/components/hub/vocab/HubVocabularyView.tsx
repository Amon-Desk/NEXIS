"use client";

import { useEffect, useMemo, useState } from "react";
import { hubMonoClass, hubPanelClass } from "@/components/hub/hubStyles";
import { useLocale } from "@/components/shared/LocaleContext";
import {
  swissActiveControlClass,
  swissFocusRing,
  swissSegmentedTrackClass,
} from "@/components/ui/swissStyles";
import type {
  VocabularyEntry,
  VocabularySetDetail,
  VocabularySetSummary,
} from "@/lib/vocab/types";
import {
  summarizeSetProgress,
  useVocabProgress,
} from "@/lib/vocab/vocabProgress";
import type {
  CertificateLevelId,
  ExamCategory,
  SchoolGrade,
  SchoolSemester,
} from "@/types/exam";
import VocabFlashcards from "./VocabFlashcards";
import VocabPractice from "./VocabPractice";
import VocabReview from "./VocabReview";
import VocabWordList from "./VocabWordList";

type LearningMode = "word_list" | "flashcards" | "practice" | "review";

interface HubVocabularyViewProps {
  category: ExamCategory;
  certificateLevel: CertificateLevelId;
  grade: SchoolGrade;
  semester: SchoolSemester;
  scopeLabel: string;
  onFocusedActivityChange: (focused: boolean) => void;
}

export default function HubVocabularyView({
  category,
  certificateLevel,
  grade,
  semester,
  scopeLabel,
  onFocusedActivityChange,
}: HubVocabularyViewProps) {
  const { t } = useLocale();
  const { progressMap, setFlashcardStatus, recordAnswer } = useVocabProgress();

  const scopeKey =
    category === "school"
      ? `school:${grade}:${semester}`
      : `cert:${certificateLevel}`;

  const [prevScopeKey, setPrevScopeKey] = useState(scopeKey);
  const [sets, setSets] = useState<VocabularySetSummary[]>([]);
  const [setsStatus, setSetsStatus] = useState<"loading" | "ready" | "error">("loading");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [selectedTopic, setSelectedTopic] = useState("");
  const [selectedCurriculum, setSelectedCurriculum] = useState("");
  const [selectedUnit, setSelectedUnit] = useState("");

  const [activeSetId, setActiveSetId] = useState<string | null>(null);
  const [activeSetDetail, setActiveSetDetail] = useState<VocabularySetDetail | null>(null);
  const [detailStatus, setDetailStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [activeMode, setActiveMode] = useState<LearningMode>("word_list");
  const [subsetEntries, setSubsetEntries] = useState<VocabularyEntry[] | null>(null);
  const [activityNonce, setActivityNonce] = useState(0);

  // Reset selected set and sub-filters synchronously when HUB academic context changes.
  // Never resets when the user only toggles EN | VI locale.
  if (prevScopeKey !== scopeKey) {
    setPrevScopeKey(scopeKey);
    setSelectedTopic("");
    setSelectedCurriculum("");
    setSelectedUnit("");
    setActiveSetId(null);
    setActiveSetDetail(null);
    setDetailStatus("idle");
    setActiveMode("word_list");
    setSubsetEntries(null);
    setSetsStatus("loading");
  }

  useEffect(() => {
    const controller = new AbortController();
    const query =
      category === "school"
        ? `category=school&grade=${encodeURIComponent(String(grade))}&semester=${encodeURIComponent(String(semester))}`
        : `category=certificate&level=${encodeURIComponent(certificateLevel)}`;

    fetch(`/api/hub/vocabulary?${query}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          ok?: boolean;
          sets?: VocabularySetSummary[];
        };
        if (!data.ok || !Array.isArray(data.sets)) {
          throw new Error("Invalid vocabulary response");
        }
        setSets(data.sets);
        setSetsStatus("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setSets([]);
        setSetsStatus("error");
      });

    return () => controller.abort();
  }, [category, certificateLevel, grade, semester, reloadNonce]);

  useEffect(() => {
    if (!activeSetId) return;
    const controller = new AbortController();

    fetch(`/api/hub/vocabulary/${encodeURIComponent(activeSetId)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          ok?: boolean;
          set?: VocabularySetDetail;
        };
        if (!data.ok || !data.set) {
          throw new Error("Invalid set detail response");
        }
        setActiveSetDetail(data.set);
        setDetailStatus("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setActiveSetDetail(null);
        setDetailStatus("error");
      });

    return () => controller.abort();
  }, [activeSetId]);

  // Expand study view to full width only during focused Flashcards/Practice sessions.
  const isFocusedActivity =
    Boolean(activeSetId) &&
    (activeMode === "flashcards" || activeMode === "practice");

  useEffect(() => {
    onFocusedActivityChange(isFocusedActivity);
  }, [isFocusedActivity, onFocusedActivityChange]);

  useEffect(() => {
    return () => {
      onFocusedActivityChange(false);
    };
  }, [onFocusedActivityChange]);

  const availableTopics = useMemo(() => {
    const out = new Set<string>();
    for (const s of sets) {
      if (s.topic?.trim()) out.add(s.topic.trim());
    }
    return [...out].sort((a, b) => a.localeCompare(b));
  }, [sets]);

  const availableCurricula = useMemo(() => {
    const out = new Set<string>();
    for (const s of sets) {
      if (s.curriculum?.trim()) out.add(s.curriculum.trim());
    }
    return [...out].sort((a, b) => a.localeCompare(b));
  }, [sets]);

  const availableUnits = useMemo(() => {
    const out = new Set<string>();
    for (const s of sets) {
      if (s.unit?.trim()) out.add(s.unit.trim());
    }
    return [...out].sort((a, b) => a.localeCompare(b));
  }, [sets]);

  const filteredSets = useMemo(() => {
    return sets.filter((s) => {
      if (category === "certificate" && selectedTopic && s.topic !== selectedTopic) {
        return false;
      }
      if (category === "school") {
        if (selectedCurriculum && s.curriculum !== selectedCurriculum) {
          return false;
        }
        if (selectedUnit && s.unit !== selectedUnit) {
          return false;
        }
      }
      return true;
    });
  }, [sets, category, selectedTopic, selectedCurriculum, selectedUnit]);

  function openSet(setId: string, mode: LearningMode) {
    if (activeSetId !== setId) {
      setActiveSetId(setId);
      setActiveSetDetail(null);
      setDetailStatus("loading");
    }
    setActiveMode(mode);
    setSubsetEntries(null);
    setActivityNonce((n) => n + 1);
  }

  function closeSet() {
    setActiveSetId(null);
    setActiveSetDetail(null);
    setDetailStatus("idle");
    setActiveMode("word_list");
    setSubsetEntries(null);
    onFocusedActivityChange(false);
  }

  function switchMode(mode: LearningMode, customSubset: VocabularyEntry[] | null = null) {
    setActiveMode(mode);
    setSubsetEntries(customSubset);
    setActivityNonce((n) => n + 1);
  }

  // Active set learning view
  if (activeSetId) {
    const allEntries = activeSetDetail?.entries ?? [];
    const targetEntries = subsetEntries ?? allEntries;
    const summary = summarizeSetProgress(allEntries, progressMap);

    const modeTabs: readonly { id: LearningMode; label: string }[] = [
      { id: "word_list", label: t.vocab.modes.wordList },
      { id: "flashcards", label: t.vocab.modes.flashcards },
      { id: "practice", label: t.vocab.modes.practice },
      { id: "review", label: t.vocab.modes.review },
    ];

    return (
      <section
        id="hub-panel-vocabulary"
        role="tabpanel"
        aria-labelledby="hub-feature-vocabulary"
        aria-label={t.vocab.sectionAria}
        className="flex min-w-0 flex-col gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hub-border pb-3">
          <div className="min-w-0 space-y-1">
            <button
              type="button"
              onClick={closeSet}
              className={`font-mono text-[11px] tracking-[0.12em] text-hub-muted uppercase hover:text-hub-accent ${swissFocusRing}`}
            >
              ‹ {t.vocab.backToSets}
            </button>
            <h2 className="text-lg font-bold text-hub-text">
              {activeSetDetail?.title ?? "…"}
            </h2>
            {activeSetDetail && (
              <p className="font-mono text-[11px] text-hub-muted">
                {[
                  scopeLabel,
                  activeSetDetail.curriculum,
                  activeSetDetail.unit,
                  activeSetDetail.topic,
                  t.vocab.wordsCount(allEntries.length),
                  t.vocab.knownCount(summary.known, summary.total),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>

          <div
            role="group"
            aria-label={t.vocab.sectionAria}
            className={`${swissSegmentedTrackClass} flex-wrap`}
          >
            {modeTabs.map((tab) => {
              const active = activeMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => switchMode(tab.id, null)}
                  className={`inline-flex h-[32px] items-center justify-center rounded-none px-2.5 font-mono text-[11px] whitespace-nowrap transition-colors ${swissFocusRing} ${
                    active
                      ? swissActiveControlClass
                      : "text-hub-muted hover:bg-hub-surface-hover hover:text-hub-text"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {detailStatus === "loading" ? (
          <div className={`${hubPanelClass} px-5 py-10 text-center text-sm text-hub-muted`}>
            {t.vocab.loading}
          </div>
        ) : detailStatus === "error" || !activeSetDetail ? (
          <div className={`${hubPanelClass} flex flex-col items-start gap-3 border-dashed px-5 py-8`}>
            <p className="text-sm text-hub-text">{t.vocab.loadError}</p>
            <button
              type="button"
              onClick={() => openSet(activeSetId, activeMode)}
              className={`border border-hub-border bg-hub-bg px-3 py-1.5 font-mono text-xs text-hub-accent hover:border-hub-accent ${swissFocusRing}`}
            >
              {t.vocab.retry}
            </button>
          </div>
        ) : activeMode === "word_list" ? (
          <VocabWordList entries={allEntries} progressMap={progressMap} />
        ) : activeMode === "flashcards" ? (
          <VocabFlashcards
            key={`fc:${activeSetDetail.id}:${activityNonce}`}
            entries={targetEntries}
            progressMap={progressMap}
            onMarkStatus={setFlashcardStatus}
          />
        ) : activeMode === "practice" ? (
          <VocabPractice
            key={`pr:${activeSetDetail.id}:${activityNonce}`}
            setId={activeSetDetail.id}
            entries={targetEntries}
            fullPool={allEntries}
            onRecordAnswer={recordAnswer}
            onReturnToSet={() => switchMode("word_list", null)}
          />
        ) : (
          <VocabReview
            entries={allEntries}
            progressMap={progressMap}
            onStartFlashcards={(subset) => switchMode("flashcards", subset)}
            onStartPractice={(subset) => switchMode("practice", subset)}
          />
        )}
      </section>
    );
  }

  // Vocabulary set discovery browser
  return (
    <section
      id="hub-panel-vocabulary"
      role="tabpanel"
      aria-labelledby="hub-feature-vocabulary"
      aria-label={t.vocab.sectionAria}
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2
          className={`${hubMonoClass} text-[11px] tracking-[0.16em] text-hub-muted`}
        >
          {t.features.vocabulary} · {scopeLabel}
        </h2>
        {setsStatus === "ready" && sets.length > 0 && (
          <p className={`${hubMonoClass} text-[11px] text-hub-muted`}>
            {filteredSets.length}/{sets.length}
          </p>
        )}
      </div>

      {/* Hierarchy filters — only shown when content provides options */}
      {setsStatus === "ready" &&
        ((category === "certificate" && availableTopics.length > 1) ||
          (category === "school" &&
            (availableCurricula.length > 1 || availableUnits.length > 1))) && (
          <div className={`${hubPanelClass} flex flex-wrap items-center gap-2 p-2.5 sm:p-3`}>
            {category === "certificate" && availableTopics.length > 1 && (
              <select
                aria-label={t.vocab.topic}
                value={selectedTopic}
                onChange={(event) => setSelectedTopic(event.target.value)}
                className={`h-8 rounded-none border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-text outline-none focus:border-hub-accent ${swissFocusRing}`}
              >
                <option value="">{t.vocab.allTopics}</option>
                {availableTopics.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
            )}

            {category === "school" && availableCurricula.length > 1 && (
              <select
                aria-label={t.vocab.curriculum}
                value={selectedCurriculum}
                onChange={(event) => setSelectedCurriculum(event.target.value)}
                className={`h-8 rounded-none border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-text outline-none focus:border-hub-accent ${swissFocusRing}`}
              >
                <option value="">{t.vocab.allCurricula}</option>
                {availableCurricula.map((curriculum) => (
                  <option key={curriculum} value={curriculum}>
                    {curriculum}
                  </option>
                ))}
              </select>
            )}

            {category === "school" && availableUnits.length > 1 && (
              <select
                aria-label={t.vocab.unit}
                value={selectedUnit}
                onChange={(event) => setSelectedUnit(event.target.value)}
                className={`h-8 rounded-none border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-text outline-none focus:border-hub-accent ${swissFocusRing}`}
              >
                <option value="">{t.vocab.allUnits}</option>
                {availableUnits.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

      {setsStatus === "loading" ? (
        <div className={`${hubPanelClass} flex items-center justify-center px-5 py-10`}>
          <p className="font-mono text-xs text-hub-muted">{t.vocab.loading}</p>
        </div>
      ) : setsStatus === "error" ? (
        <div className={`${hubPanelClass} flex flex-col items-start gap-3 border-dashed px-5 py-8`}>
          <p className="text-sm text-hub-text">{t.vocab.loadError}</p>
          <button
            type="button"
            onClick={() => {
              setSetsStatus("loading");
              setReloadNonce((n) => n + 1);
            }}
            className={`border border-hub-border bg-hub-bg px-3 py-1.5 font-mono text-xs text-hub-accent hover:border-hub-accent ${swissFocusRing}`}
          >
            {t.vocab.retry}
          </button>
        </div>
      ) : sets.length === 0 ? (
        <div className={`${hubPanelClass} flex items-center justify-center border-dashed px-5 py-10`}>
          <p className="text-sm text-hub-muted">{t.vocab.emptyLevel}</p>
        </div>
      ) : filteredSets.length === 0 ? (
        <div className={`${hubPanelClass} flex items-center justify-center border-dashed px-5 py-10`}>
          <p className="text-sm text-hub-muted">{t.vocab.emptyFilter}</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filteredSets.map((set) => {
            const metaLine = [
              set.curriculum,
              set.unit,
              set.topic,
              set.subtopic,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <li
                key={set.id}
                className={`${hubPanelClass} flex flex-col justify-between gap-4 p-4`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`${hubMonoClass} text-[10px] tracking-[0.14em] text-hub-accent`}
                    >
                      {t.vocab.setBadge}
                    </span>
                    <span className="font-mono text-[11px] text-hub-muted">
                      {t.vocab.wordsCount(set.entryCount)}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-hub-text">
                    {set.title}
                  </h3>
                  {metaLine && (
                    <p className="font-mono text-[11px] text-hub-muted">
                      {metaLine}
                    </p>
                  )}
                  {set.description && (
                    <p className="line-clamp-2 text-xs leading-relaxed text-hub-muted">
                      {set.description}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 border-t border-hub-border pt-3">
                  <button
                    type="button"
                    onClick={() => openSet(set.id, "word_list")}
                    className={`inline-flex min-h-[34px] items-center justify-center border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-text uppercase hover:border-hub-accent hover:text-hub-accent ${swissFocusRing}`}
                  >
                    {t.vocab.modes.wordList}
                  </button>
                  <button
                    type="button"
                    onClick={() => openSet(set.id, "flashcards")}
                    className={`inline-flex min-h-[34px] items-center justify-center border border-hub-accent/60 bg-hub-accent/10 px-2.5 font-mono text-[11px] font-medium text-hub-accent uppercase hover:bg-hub-accent/20 ${swissFocusRing}`}
                  >
                    {t.vocab.modes.flashcards}
                  </button>
                  <button
                    type="button"
                    onClick={() => openSet(set.id, "practice")}
                    className={`inline-flex min-h-[34px] items-center justify-center border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-text uppercase hover:border-hub-accent hover:text-hub-accent ${swissFocusRing}`}
                  >
                    {t.vocab.modes.practice}
                  </button>
                  <button
                    type="button"
                    onClick={() => openSet(set.id, "review")}
                    className={`inline-flex min-h-[34px] items-center justify-center border border-hub-border bg-hub-bg px-2.5 font-mono text-[11px] text-hub-muted uppercase hover:border-hub-muted hover:text-hub-text ${swissFocusRing}`}
                  >
                    {t.vocab.modes.review}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
