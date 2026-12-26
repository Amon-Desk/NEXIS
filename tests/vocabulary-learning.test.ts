import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDistractors,
  createPracticeSession,
  validateTypedAnswer,
} from "@/lib/vocab/practiceEngine";
import type { VocabularyEntry } from "@/lib/vocab/types";
import {
  filterReviewEntries,
  markEntryFlashcardStatus,
  recordPracticeAnswer,
  summarizeSetProgress,
  VOCAB_PROGRESS_STORAGE_KEY,
} from "@/lib/vocab/vocabProgress";

function makeEntry(overrides: Partial<VocabularyEntry> & { id: string; word: string; meaningVi: string }): VocabularyEntry {
  return {
    wordNormalized: overrides.word.trim().toLowerCase().replace(/\s+/g, " "),
    partOfSpeech: null,
    meaningNormalized: overrides.meaningVi.trim().toLowerCase().replace(/\s+/g, " "),
    definitionEn: null,
    exampleSentence: null,
    ipa: null,
    acceptedAlternatives: [],
    audioPath: null,
    imagePath: null,
    sourceInfo: null,
    createdBy: null,
    createdAt: "2026-12-26T00:00:00Z",
    updatedAt: "2026-12-26T00:00:00Z",
    ...overrides,
  };
}

describe("Vocabulary Learning — Practice Engine", () => {
  it("validates typed recall strictly with whitespace/case normalization and accepted alternatives", () => {
    const entry = makeEntry({
      id: "e1",
      word: "look after",
      meaningVi: "chăm sóc",
      acceptedAlternatives: ["take care of"],
    });
    assert.equal(validateTypedAnswer("  Look   After  ", entry), true);
    assert.equal(validateTypedAnswer("take care of", entry), true);
    assert.equal(validateTypedAnswer("look for", entry), false);
    assert.equal(validateTypedAnswer("lookafter", entry), false);
    assert.equal(validateTypedAnswer("", entry), false);

    const hyphenated = makeEntry({
      id: "e2",
      word: "well-known",
      meaningVi: "nổi tiếng",
    });
    assert.equal(validateTypedAnswer("well-known", hyphenated), true);
    assert.equal(validateTypedAnswer("wellknown", hyphenated), false);
  });

  it("prevents ambiguous distractors, prefers matching POS, and handles small/1-word sets cleanly", () => {
    const bookNoun = makeEntry({
      id: "b1",
      word: "book",
      partOfSpeech: "noun",
      meaningVi: "quyển sách",
    });
    const bookVerb = makeEntry({
      id: "b2",
      word: "book",
      partOfSpeech: "verb",
      meaningVi: "đặt vé",
    });
    const ticket = makeEntry({
      id: "t1",
      word: "ticket",
      partOfSpeech: "noun",
      meaningVi: "vé tàu xe",
    });
    const timetable = makeEntry({
      id: "tt1",
      word: "timetable",
      partOfSpeech: "noun",
      meaningVi: "thời khóa biểu",
    });
    const commute = makeEntry({
      id: "c1",
      word: "commute",
      partOfSpeech: "verb",
      meaningVi: "đi lại",
    });
    const sameMeaning = makeEntry({
      id: "sm1",
      word: "volume",
      partOfSpeech: "noun",
      meaningVi: "quyển sách",
    });

    const pool = [bookNoun, bookVerb, ticket, timetable, commute, sameMeaning];
    const distractors = buildDistractors(bookNoun, pool, "en_to_vi", 3, () => 0.1);

    // Must exclude bookVerb (same spelling) and sameMeaning (identical meaningVi)
    assert.ok(!distractors.some((d) => d.id === bookVerb.id));
    assert.ok(!distractors.some((d) => d.id === sameMeaning.id));
    // First distractors should prefer matching POS ("noun")
    assert.equal(distractors[0].partOfSpeech, "noun");
    assert.equal(distractors[1].partOfSpeech, "noun");

    // 2-word set -> MCQ with 2 options (no fabricated options)
    const twoWordSession = createPracticeSession({
      setId: "set-2",
      entries: [ticket, timetable],
      requestedMode: "en_to_vi",
      rng: () => 0.5,
    });
    assert.equal(twoWordSession.questions.length, 2);
    assert.equal(twoWordSession.questions[0].effectiveMode, "en_to_vi");
    assert.equal(twoWordSession.questions[0].options.length, 2);
    assert.equal(twoWordSession.questions[0].fellBackToTyped, false);

    // 1-word set -> falls back to typed_recall without blocking
    const oneWordSession = createPracticeSession({
      setId: "set-1",
      entries: [ticket],
      requestedMode: "en_to_vi",
      rng: () => 0.5,
    });
    assert.equal(oneWordSession.questions[0].effectiveMode, "typed_recall");
    assert.equal(oneWordSession.questions[0].fellBackToTyped, true);

    // Distinct session IDs on repeated sessions
    const repeatSession = createPracticeSession({
      setId: "set-1",
      entries: [ticket],
      requestedMode: "en_to_vi",
      rng: () => 0.5,
    });
    assert.notEqual(oneWordSession.sessionId, repeatSession.sessionId);
  });
});

describe("Vocabulary Learning — Progress Persistence Helpers", () => {
  it("uses an isolated storage namespace and tracks Known, Needs Review, and Review queue accurately", () => {
    assert.ok(VOCAB_PROGRESS_STORAGE_KEY.startsWith("nexis:vocab-progress"));
    assert.ok(!VOCAB_PROGRESS_STORAGE_KEY.includes("simulacrum"));

    const e1 = makeEntry({ id: "e1", word: "passenger", meaningVi: "hành khách" });
    const e2 = makeEntry({ id: "e2", word: "platform", meaningVi: "sân ga" });
    const e3 = makeEntry({ id: "e3", word: "arrival", meaningVi: "sự đến" });
    const entries = [e1, e2, e3];

    let map = {};
    map = markEntryFlashcardStatus(map, "e1", "known", "2026-12-26T10:00:00Z");
    map = markEntryFlashcardStatus(map, "e2", "needs_review", "2026-12-26T10:01:00Z");
    map = recordPracticeAnswer(map, "e3", false, "2026-12-26T10:02:00Z");
    map = recordPracticeAnswer(map, "e1", true, "2026-12-26T10:03:00Z");

    const summary = summarizeSetProgress(entries, map);
    assert.deepEqual(summary, {
      total: 3,
      known: 1,
      needsReview: 2,
      unseen: 0,
    });

    const reviewOnly = filterReviewEntries(entries, map, false);
    assert.deepEqual(
      reviewOnly.map((e) => e.id),
      ["e2", "e3"],
    );

    const reviewWithKnown = filterReviewEntries(entries, map, true);
    assert.deepEqual(
      reviewWithKnown.map((e) => e.id),
      ["e1", "e2", "e3"],
    );
  });
});
