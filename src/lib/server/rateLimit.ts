/**
 * Lightweight in-memory login throttle. State lives per server process only,
 * which is enough to slow down PIN guessing on a single deployment.
 */

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 60_000;
/** Failure counts older than this are forgotten without locking. */
const ATTEMPT_WINDOW_MS = 10 * 60_000;
const MAX_TRACKED_KEYS = 5_000;

interface LoginAttempt {
  failures: number;
  /** Unix ms timestamp when the lock ends; 0 while not locked. */
  lockedUntil: number;
  lastFailureAt: number;
}

const attempts = new Map<string, LoginAttempt>();

function isStale(state: LoginAttempt, now: number): boolean {
  return state.lockedUntil > 0
    ? state.lockedUntil <= now
    : now - state.lastFailureAt > ATTEMPT_WINDOW_MS;
}

function pruneIfNeeded(now: number): void {
  if (attempts.size < MAX_TRACKED_KEYS) return;

  for (const [key, state] of attempts) {
    if (isStale(state, now)) attempts.delete(key);
  }

  // Hard cap: drop the oldest entries so memory stays bounded.
  while (attempts.size >= MAX_TRACKED_KEYS) {
    const oldest = attempts.keys().next();
    if (oldest.done) break;
    attempts.delete(oldest.value);
  }
}

/** Milliseconds left on the lock, or 0 when login is allowed. */
export function getLoginLockRemainingMs(
  key: string,
  now: number = Date.now(),
): number {
  const state = attempts.get(key);
  if (!state || state.lockedUntil === 0) return 0;

  const remaining = state.lockedUntil - now;
  if (remaining <= 0) {
    attempts.delete(key);
    return 0;
  }
  return remaining;
}

/** Records a failed login; the 5th failure locks the key for 60 seconds. */
export function registerFailedLogin(
  key: string,
  now: number = Date.now(),
): void {
  pruneIfNeeded(now);

  const state = attempts.get(key);
  const previous =
    state && !isStale(state, now) && state.lockedUntil === 0
      ? state.failures
      : 0;
  const failures = previous + 1;

  if (failures >= MAX_FAILED_ATTEMPTS) {
    attempts.set(key, {
      failures: 0,
      lockedUntil: now + LOCK_DURATION_MS,
      lastFailureAt: now,
    });
    return;
  }

  attempts.set(key, { failures, lockedUntil: 0, lastFailureAt: now });
}

/** Clears the failure counter after a successful login. */
export function clearLoginAttempts(key: string): void {
  attempts.delete(key);
}

interface WindowBucket {
  count: number;
  resetAt: number;
}

const windowBuckets = new Map<string, WindowBucket>();

/**
 * Fixed-window request throttle used to prevent submission-code enumeration
 * and credential brute-forcing on sensitive account endpoints.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  now: number = Date.now(),
): { allowed: boolean; retryAfterSeconds: number } {
  if (windowBuckets.size >= MAX_TRACKED_KEYS) {
    for (const [bucketKey, bucket] of windowBuckets) {
      if (bucket.resetAt <= now) windowBuckets.delete(bucketKey);
    }
    while (windowBuckets.size >= MAX_TRACKED_KEYS) {
      const oldest = windowBuckets.keys().next();
      if (oldest.done) break;
      windowBuckets.delete(oldest.value);
    }
  }

  const current = windowBuckets.get(key);
  if (!current || current.resetAt <= now) {
    windowBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (current.count >= maxRequests) {
    const remainingMs = Math.max(1_000, current.resetAt - now);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(remainingMs / 1000),
    };
  }

  current.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/** Extracts a best-effort client IP for per-client rate limiting. */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}
