import crypto from "node:crypto";

function normalizeIdentityPart(value: string): string {
  return value.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Builds a privacy-preserving, deterministic student identity key for Ranked
 * Leaderboard best-attempt deduplication.
 *
 * Scopes student identity by `(teacherId, studentClass, studentName)` so
 * identical display names in different classes or under different teachers are
 * never conflated as the same student, while never exposing teacher/class PII.
 */
export function buildRankedStudentKey(input: {
  teacherId: string;
  studentName: string;
  studentClass: string;
}): string {
  const normalized = [
    input.teacherId.trim().toLowerCase(),
    normalizeIdentityPart(input.studentClass),
    normalizeIdentityPart(input.studentName),
  ].join("|");

  return crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 32);
}
