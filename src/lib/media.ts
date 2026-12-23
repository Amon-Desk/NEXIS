const ABSOLUTE_URL = /^(?:[a-z][a-z\d+.-]*:)?\/\//i;

/**
 * Resolves a relative media path against NEXT_PUBLIC_MEDIA_BASE_URL,
 * handling leading/trailing slashes cleanly.
 * Returns undefined for empty paths; absolute URLs are returned unchanged.
 */
export function getMediaUrl(path?: string): string | undefined {
  if (!path) return undefined;

  const trimmedPath = path.trim();
  if (!trimmedPath) return undefined;

  if (ABSOLUTE_URL.test(trimmedPath) || trimmedPath.startsWith("data:")) {
    return trimmedPath;
  }

  // Literal access so Next.js inlines the value in client bundles.
  const base = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  const relative = trimmedPath.replace(/^\/+/, "");

  return base ? `${base}/${relative}` : `/${relative}`;
}
