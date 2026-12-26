import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_HUB_LOCALE,
  formatLocaleDate,
  formatLocaleNumber,
  getHubDictionary,
  HUB_LOCALE_STORAGE_KEY,
  isHubLocale,
} from "@/lib/i18n";

function collectLeafPaths(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  const paths: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      paths.push(...collectLeafPaths(value, next));
    } else {
      paths.push(next);
    }
  }
  return paths.sort();
}

test("Default locale is strictly English regardless of environment", () => {
  assert.equal(DEFAULT_HUB_LOCALE, "en");
  assert.equal(HUB_LOCALE_STORAGE_KEY, "nexis:locale:v1");
  assert.equal(isHubLocale("en"), true);
  assert.equal(isHubLocale("vi"), true);
  assert.equal(isHubLocale("fr"), false);
  assert.equal(isHubLocale(null), false);
});

test("English and Vietnamese dictionaries have complete 1:1 key parity and exact terminology", () => {
  const en = getHubDictionary("en");
  const vi = getHubDictionary("vi");

  assert.deepEqual(collectLeafPaths(en), collectLeafPaths(vi));

  // Core heading & supporting copy
  assert.equal(en.hero.heading, "ENGLISH PRACTICE");
  assert.equal(vi.hero.heading, "LUYỆN TẬP TIẾNG ANH");
  assert.equal(en.hero.subtitle, "Practice exams. Build your vocabulary.");
  assert.equal(vi.hero.subtitle, "Luyện đề và mở rộng vốn từ vựng.");

  // Section 5.5 terminology table
  assert.equal(en.domains.certificate, "Certificate");
  assert.equal(vi.domains.certificate, "Chứng chỉ");
  assert.equal(en.domains.school, "School");
  assert.equal(vi.domains.school, "Ôn thi ở trường");
  assert.equal(en.features.catalog, "Catalog");
  assert.equal(vi.features.catalog, "Danh mục đề");
  assert.equal(en.features.vocabulary, "Vocabulary");
  assert.equal(vi.features.vocabulary, "Từ vựng");
  assert.equal(en.header.retryMistakes, "Retry Mistakes");
  assert.equal(vi.header.retryMistakes, "Luyện lại câu sai");
  assert.equal(en.catalog.cardAction, "Start Exam");
  assert.equal(vi.catalog.cardAction, "Bắt đầu thi");
  assert.equal(en.simulacrum.scopes.full, "Full Exam");
  assert.equal(vi.simulacrum.scopes.full, "Toàn bộ kỹ năng");
  assert.equal(en.simulacrum.scopes.reading, "Reading");
  assert.equal(vi.simulacrum.scopes.reading, "Đọc");
  assert.equal(en.simulacrum.scopes.listening, "Listening");
  assert.equal(vi.simulacrum.scopes.listening, "Nghe");
  assert.equal(en.simulacrum.scopes.writing, "Writing");
  assert.equal(vi.simulacrum.scopes.writing, "Viết");
  assert.equal(en.leaderboard.thisWeek, "This Week");
  assert.equal(vi.leaderboard.thisWeek, "Tuần này");
  assert.equal(en.leaderboard.allTime, "All Time");
  assert.equal(vi.leaderboard.allTime, "Tất cả");
  assert.equal(en.pagination.previous, "Previous");
  assert.equal(vi.pagination.previous, "Trang trước");
  assert.equal(en.pagination.next, "Next");
  assert.equal(vi.pagination.next, "Trang sau");
  assert.equal(en.vocab.modes.wordList, "Word List");
  assert.equal(vi.vocab.modes.wordList, "Danh sách từ");
  assert.equal(en.vocab.modes.flashcards, "Flashcards");
  assert.equal(vi.vocab.modes.flashcards, "Thẻ ghi nhớ");
  assert.equal(en.vocab.modes.practice, "Practice");
  assert.equal(vi.vocab.modes.practice, "Luyện tập");
  assert.equal(en.vocab.modes.review, "Review");
  assert.equal(vi.vocab.modes.review, "Ôn lại");
  assert.equal(en.vocab.status.known, "Known");
  assert.equal(vi.vocab.status.known, "Đã nhớ");
  assert.equal(en.vocab.status.needsReview, "Needs Review");
  assert.equal(vi.vocab.status.needsReview, "Cần ôn lại");
  assert.equal(en.vocab.emptyLevel, "No vocabulary sets available for this level yet.");
  assert.equal(vi.vocab.emptyLevel, "Cấp độ này chưa có bộ từ vựng.");

  // Product names preserved verbatim across both locales
  assert.equal(en.header.studio, "STUDIO");
  assert.equal(vi.header.studio, "STUDIO");
  assert.equal(en.simulacrum.badgeTitle, "SIMULACRUM");
  assert.equal(vi.simulacrum.badgeTitle, "SIMULACRUM");

  // Readiness states remain distinct
  assert.notEqual(en.simulacrum.readiness.NO_BLUEPRINT, en.simulacrum.readiness.AWAITING_EXAM_APPROVAL);
  assert.notEqual(vi.simulacrum.readiness.NO_PUBLISHED_SOURCES, vi.simulacrum.readiness.TEACHER_ALLOWLIST_EMPTY);
});

test("Locale-aware formatting handles counts and dates without throwing", () => {
  assert.equal(formatLocaleNumber(1234, "en"), "1,234");
  assert.ok(formatLocaleDate("2026-12-27T00:00:00Z", "en").includes("2026"));
  assert.ok(formatLocaleDate("2026-12-27T00:00:00Z", "vi").includes("2026"));
  assert.equal(formatLocaleDate("invalid-date", "en"), "—");
});
