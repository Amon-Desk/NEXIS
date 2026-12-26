import fs from "node:fs";
import path from "node:path";

const SAFE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

export function assertSafeId(value: string, label = "identifier"): string {
  if (typeof value !== "string" || !SAFE_ID_RE.test(value)) {
    throw new Error(`Invalid ${label}: "${String(value)}"`);
  }
  return value;
}

export function sanitizeFileName(rawName: string): string {
  const base = path.basename(String(rawName || "").trim());
  const cleaned = base
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned === "." || cleaned === "..") {
    throw new Error(`Unsafe file name: "${rawName}"`);
  }
  return cleaned;
}

export function assertWithinDirectory(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  const normalizedBase =
    process.platform === "win32" ? resolvedBase.toLowerCase() : resolvedBase;
  const normalizedTarget =
    process.platform === "win32" ? resolvedTarget.toLowerCase() : resolvedTarget;

  if (
    normalizedTarget !== normalizedBase &&
    !normalizedTarget.startsWith(normalizedBase + path.sep)
  ) {
    throw new Error(
      `Path boundary violation: "${resolvedTarget}" escapes "${resolvedBase}"`,
    );
  }
  return resolvedTarget;
}

/**
 * Validates a ZIP entry path before extraction to prevent zip-slip traversal.
 */
export function resolveSafeZipEntryPath(destDir: string, entryName: string): string {
  const normalized = entryName.replace(/\\/g, "/");
  if (
    !normalized ||
    normalized.startsWith("/") ||
    /^[a-zA-Z]:/.test(normalized) ||
    normalized.split("/").includes("..")
  ) {
    throw new Error(`Blocked unsafe archive entry path: "${entryName}"`);
  }
  return assertWithinDirectory(destDir, path.join(destDir, normalized));
}

export function isAllowedIpcSender(
  senderUrl: string | undefined,
  devUrl: string | undefined,
): boolean {
  if (!senderUrl) return false;
  if (senderUrl.startsWith("file://")) return true;
  if (devUrl) {
    try {
      const expected = new URL(devUrl);
      const actual = new URL(senderUrl);
      return (
        expected.origin === actual.origin &&
        (actual.hostname === "127.0.0.1" || actual.hostname === "localhost")
      );
    } catch {
      return false;
    }
  }
  return false;
}

export function assertExistingFile(filePath: string): string {
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new Error("File path must be a non-empty string.");
  }
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new Error(`File does not exist: ${resolved}`);
  }
  return resolved;
}
