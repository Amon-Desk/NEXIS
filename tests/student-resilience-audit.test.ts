import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { isAnswerFilled } from "@/lib/answers";
import {
  ExamNavigationController,
  NEXIS_SENTINEL_KEY,
  type HistoryLike,
} from "@/lib/examNavigation";
import { normalizeShortText } from "@/lib/imageScoring";
import {
  buildSimulacrumScopeKey,
  readActiveSimulacrumAttempt,
  saveActiveSimulacrumAttempt,
  type SimulacrumActiveAttempt,
} from "@/lib/simulacrumAttempt";
import { submitOfficialResult } from "@/lib/submit";
import type { ExamData } from "@/types/exam";

/** Minimal in-memory browser History stack simulator for deterministic testing. */
class MockHistory implements HistoryLike {
  entries: Array<{ state: unknown; url: string }>;
  index: number;
  private onPop?: () => void;

  constructor(initialEntries: Array<{ state: unknown; url: string }>) {
    this.entries = [...initialEntries];
    this.index = this.entries.length - 1;
  }

  bindPopState(handler: () => void) {
    this.onPop = handler;
  }

  get state(): unknown {
    return this.entries[this.index]?.state ?? null;
  }

  get length(): number {
    return this.entries.length;
  }

  get href(): string {
    return this.entries[this.index]?.url ?? "/";
  }

  pushState(data: unknown, _unused: string, url?: string | URL | null): void {
    this.entries = this.entries.slice(0, this.index + 1);
    this.entries.push({ state: data, url: String(url ?? this.href) });
    this.index = this.entries.length - 1;
  }

  replaceState(data: unknown, _unused: string, url?: string | URL | null): void {
    this.entries[this.index] = {
      state: data,
      url: String(url ?? this.href),
    };
  }

  back(): void {
    this.go(-1);
  }

  go(delta = 0): void {
    const next = this.index + delta;
    if (next < 0 || next >= this.entries.length) return;
    this.index = next;
    this.onPop?.();
  }
}

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

test("NAV-01: Browser Back closes active image viewer before leaving exam and preserves Next.js state", () => {
  const history = new MockHistory([
    { state: { __NA: true, page: "hub" }, url: "/" },
    { state: { __NA: true, tree: ["exam"] }, url: "/exam/starters/st-01" },
  ]);
  let fallbackNavigated = false;
  const controller = new ExamNavigationController({
    history,
    getHref: () => history.href,
    navigateFallback: () => {
      fallbackNavigated = true;
    },
  });
  history.bindPopState(() => controller.handlePopState());

  let leavePrompted = 0;
  let imageOpen = false;

  // Exam starts -> arms single sentinel while preserving Next.js __NA/tree keys.
  controller.armExamGuard(() => {
    leavePrompted += 1;
  });
  assert.equal(history.length, 3);
  assert.equal((history.state as Record<string, unknown>).__NA, true);
  assert.equal(
    (history.state as Record<string, unknown>)[NEXIS_SENTINEL_KEY],
    "exam",
  );

  // Student opens an exam image -> pushes user-activated overlay entry on top of sentinel.
  imageOpen = true;
  controller.pushOverlay({
    id: "img-1",
    onClose: () => {
      imageOpen = false;
    },
  });
  assert.equal(history.length, 4);

  // Student presses Back -> closes image, lands cleanly on exam sentinel (no pushState in popstate).
  history.back();
  assert.equal(imageOpen, false);
  assert.equal(leavePrompted, 0);
  assert.equal(history.href, "/exam/starters/st-01");
  assert.equal(fallbackNavigated, false);
  assert.equal(history.index, 2);
});

test("NAV-01: Repeated image open/close (mixing Back and Close button) never bloats history or exits exam", () => {
  const history = new MockHistory([
    { state: null, url: "/" },
    { state: null, url: "/exam/movers/mv-01" },
  ]);
  const controller = new ExamNavigationController({
    history,
    getHref: () => history.href,
    navigateFallback: () => {},
  });
  history.bindPopState(() => controller.handlePopState());

  let leavePrompted = 0;
  controller.armExamGuard(() => {
    leavePrompted += 1;
  });

  for (let i = 0; i < 6; i += 1) {
    let open = true;
    const id = `img-${i}`;
    controller.pushOverlay({
      id,
      onClose: () => {
        open = false;
      },
    });
    if (i % 2 === 0) {
      // Close via browser/system Back.
      history.back();
      assert.equal(open, false);
    } else {
      // Close via Close button / Escape / backdrop.
      open = false;
      controller.removeOverlay(id);
    }
    assert.equal(history.index, 2, `history index returns cleanly to exam sentinel on cycle ${i}`);
    assert.equal(leavePrompted, 0);
  }
});

test("NAV-01 & NAV-02: LIFO overlay order -> Back closes top overlay, then prompts leave, then re-arms on stay or exits on confirm", () => {
  const history = new MockHistory([
    { state: null, url: "/" },
    { state: null, url: "/ranked?category=certificate&level=ket&attempt=att_1" },
  ]);
  const controller = new ExamNavigationController({
    history,
    getHref: () => history.href,
    navigateFallback: () => {},
  });
  history.bindPopState(() => controller.handlePopState());

  let navOpen = true;
  let imgOpen = true;
  let leaveOpen = false;

  controller.armExamGuard(() => {
    leaveOpen = true;
  });

  controller.pushOverlay({
    id: "question-nav",
    onClose: () => {
      navOpen = false;
    },
  });
  controller.pushOverlay({
    id: "image-zoom",
    onClose: () => {
      imgOpen = false;
    },
  });

  // 1st Back -> closes image zoom only.
  history.back();
  assert.equal(imgOpen, false);
  assert.equal(navOpen, true);
  assert.equal(leaveOpen, false);

  // 2nd Back -> closes question navigator.
  history.back();
  assert.equal(navOpen, false);
  assert.equal(leaveOpen, false);

  // 3rd Back (no overlays left) -> pops exam sentinel and opens leave confirmation dialog.
  history.back();
  assert.equal(leaveOpen, true);
  assert.equal(
    history.href,
    "/ranked?category=certificate&level=ket&attempt=att_1",
  );

  // Student clicks "Continue exam" -> closes leave dialog and re-arms sentinel (user gesture).
  leaveOpen = false;
  controller.rearmExamGuard();
  assert.equal(history.index, 2);

  // 4th Back -> opens leave dialog again; student confirms leaving -> returns to Hub.
  history.back();
  assert.equal(leaveOpen, true);
  controller.confirmLeave();
  assert.equal(history.href, "/");
});

test("NAV-01: Standalone overlay on unguarded ResultScreen closes on Back and cleans sentinel on button close", () => {
  const history = new MockHistory([
    { state: null, url: "/" },
    { state: null, url: "/exam/starters/st-01" },
  ]);
  const controller = new ExamNavigationController({
    history,
    getHref: () => history.href,
    navigateFallback: () => {},
  });
  history.bindPopState(() => controller.handlePopState());

  // Open image on ResultScreen (no exam guard), close with Close button.
  controller.pushOverlay({ id: "res-img-1", onClose: () => {} });
  assert.equal(history.length, 3);
  controller.removeOverlay("res-img-1");
  // Sentinel was popped cleanly, so current index is back at Exam page.
  assert.equal(history.index, 1);

  // Next Back navigates directly to Hub on the first press.
  history.back();
  assert.equal(history.href, "/");
});

test("NAV-01: Async history.back() during React StrictMode double-mount does not prematurely close overlay", () => {
  // Simulate browser async history.back() (queued popstate after synchronous remount).
  const queuedBacks: Array<() => void> = [];
  const history = new MockHistory([
    { state: null, url: "/" },
    { state: null, url: "/exam/starters/st-01" },
  ]);
  const asyncHistory: HistoryLike = {
    get state() {
      return history.state;
    },
    get length() {
      return history.length;
    },
    pushState: (d, u, url) => history.pushState(d, u, url),
    replaceState: (d, u, url) => history.replaceState(d, u, url),
    back: () => {
      queuedBacks.push(() => history.back());
    },
    go: (delta) => history.go(delta),
  };

  const controller = new ExamNavigationController({
    history: asyncHistory,
    getHref: () => history.href,
    navigateFallback: () => {},
  });
  history.bindPopState(() => controller.handlePopState());

  let open = true;
  controller.armExamGuard(() => {});

  // React StrictMode: Mount 1 -> Cleanup 1 (queues async back) -> Mount 2.
  controller.pushOverlay({ id: ":r1:", onClose: () => { open = false; } });
  controller.removeOverlay(":r1:");
  controller.pushOverlay({ id: ":r1:", onClose: () => { open = false; } });

  // Flush the queued async history.back() from Cleanup 1.
  while (queuedBacks.length > 0) queuedBacks.shift()!();

  // Overlay MUST remain open!
  assert.equal(open, true);
  assert.equal(controller.overlayCount, 1);

  // Real user Back now closes the overlay cleanly.
  history.back();
  assert.equal(open, false);
  assert.equal(history.href, "/exam/starters/st-01");
});

test("SES-02: Expired active Simulacrum attempt is recoverable for auto-submission with includeExpired", () => {
  const local = new MemoryStorage();
  const scope = { category: "certificate" as const, level: "ket" as const };
  const scopeKey = buildSimulacrumScopeKey(scope, "full");
  const exam: ExamData = {
    id: "gen-ket-1",
    level: "ket",
    title: "KET Simulacrum",
    durationMin: 30,
    parts: [],
  };

  const now = 1_700_000_000_000;
  const record: SimulacrumActiveAttempt = {
    status: "active",
    attemptId: "att_expired_1",
    scope,
    scopeKey,
    skillScope: "full",
    simulationMode: "anonymous",
    generatedId: "gen-ket-1",
    blueprintId: "bp-ket",
    blueprintVersion: 1,
    exam,
    answers: { q1: "a", q2: "garden" },
    deadlineMs: now - 15_000, // expired 15 seconds ago
    remainingSec: 0,
    currentPartIndex: 0,
    flaggedQuestionIds: [],
    studentName: "",
    className: "",
    teacherName: "",
    target: null,
    rankedSessionToken: "",
    anonymousSimulationToken: "anon-token-123",
    startedAtMs: now - 1_815_000,
    updatedAtMs: now - 20_000,
  };

  saveActiveSimulacrumAttempt(record, { local });

  // Lobby check (default includeExpired: false) does not offer expired attempts as resumable.
  assert.equal(
    readActiveSimulacrumAttempt("att_expired_1", now, { local }),
    null,
  );

  // Direct `?attempt=` restore (includeExpired: true) recovers the saved answers
  // with remainingSec = 0 so RankedExamShell can auto-submit them cleanly.
  const recovered = readActiveSimulacrumAttempt("att_expired_1", now, {
    local,
    includeExpired: true,
  });
  assert.ok(recovered);
  assert.equal(recovered.remainingSec, 0);
  assert.deepEqual(recovered.answers, { q1: "a", q2: "garden" });
});

test("SUB-01: submitOfficialResult aborts stalled requests on timeout and returns retryable error", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((_input: unknown, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new DOMException("Aborted", "AbortError"));
      });
    });
  }) as typeof fetch;

  try {
    const outcome = await submitOfficialResult(
      {
        teacherId: "t-1",
        reportCode: "ABC12",
        result: {
          timestamp: new Date().toISOString(),
          teacherName: "Teacher A",
          studentName: "Student A",
          className: "5A",
          examId: "st-01",
          examTitle: "Starters 1",
          score: 10,
          total: 10,
          durationSec: 120,
          wrongQuestions: "",
          answers: {},
          clientSubmissionId: "sub-timeout-test",
        },
      },
      { timeoutMs: 25 },
    );

    assert.equal(outcome.status, "error");
    assert.ok(outcome.message && outcome.message.includes("quá thời gian"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("INP-01: AnswerRows never toggles selected choices to empty string and whitespace normalization stays intact", () => {
  const answerRowsPath = path.join(
    process.cwd(),
    "src",
    "components",
    "exam",
    "AnswerRows.tsx",
  );
  const src = fs.readFileSync(answerRowsPath, "utf8");
  assert.equal(
    src.includes('onChange(selected ? "" : option.id)'),
    false,
    "Re-tapping an already-selected MCQ/Toggle/PictureMcq option must not clear the answer",
  );

  // Whitespace resilience checks
  assert.equal(normalizeShortText("  The   Garden \n"), "the garden");
  assert.equal(isAnswerFilled("   "), false);
  assert.equal(isAnswerFilled("  cat  "), true);
});

test("AUD-01: AudioPlayer avoids render-time setState and pauses when hidden on non-listening parts", () => {
  const audioPlayerPath = path.join(
    process.cwd(),
    "src",
    "components",
    "exam",
    "AudioPlayer.tsx",
  );
  const src = fs.readFileSync(audioPlayerPath, "utf8");
  assert.equal(
    src.includes("if (targetSrc && targetSrc !== activeSrc) setActiveSrc(targetSrc);"),
    false,
    "AudioPlayer must not call setActiveSrc synchronously during render",
  );
  assert.equal(
    src.includes("if (!visible)"),
    true,
    "AudioPlayer must pause playback when hidden on non-listening parts",
  );
});
