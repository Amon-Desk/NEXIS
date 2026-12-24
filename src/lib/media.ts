const ABSOLUTE_URL = /^(?:[a-z][a-z\d+.-]*:)?\/\//i;
const INLINE_URL = /^(?:data|blob):/i;
const FULL_SCHEME_URL = /^[a-z][a-z\d+.-]*:\/\//i;

/** Cloudflare R2 public base URL without a trailing slash; empty when unset. */
export function getMediaBaseUrl(): string {
  // Literal access so Next.js inlines the value in client bundles.
  const raw = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  if (!raw) return "";
  // A scheme-less host ("pub-xxx.r2.dev") still has to become a full URL;
  // a leading slash means a path prefix and is kept as it is.
  if (!FULL_SCHEME_URL.test(raw) && !raw.startsWith("/")) {
    return `https://${raw}`;
  }
  return raw;
}

/** True for URLs that must be used verbatim (http(s), `//cdn`, data:, blob:). */
function isVerbatimUrl(path: string): boolean {
  return ABSOLUTE_URL.test(path) || INLINE_URL.test(path);
}

/** Storage key without leading slashes, so joins never double a `/`. */
function storageKey(path: string): string {
  return path.replace(/^\/+/, "");
}

/**
 * Resolves a media path to the URL the browser should request.
 *
 * - `https://…`, `//cdn…`, `data:` and `blob:` URLs are returned unchanged.
 * - Root-relative paths (`/movers/…`) are bundled `public/` files, so they are
 *   never prefixed with the R2 base URL.
 * - Storage keys (`movers/mv-01/part1-scene.jpg`) are joined onto
 *   NEXT_PUBLIC_MEDIA_BASE_URL, or served from `/key` when it is unset.
 *
 * Idempotent: an already resolved URL is returned unchanged, so calling this
 * twice can never double-prefix a path.
 */
export function getMediaUrl(path?: string): string | undefined {
  const trimmed = path?.trim();
  if (!trimmed) return undefined;
  if (isVerbatimUrl(trimmed) || trimmed.startsWith("/")) return trimmed;

  const base = getMediaBaseUrl();
  const key = storageKey(trimmed);
  return base ? `${base}/${key}` : `/${key}`;
}

/**
 * Bundled `public/` copy of a storage key, used as a one-shot retry when the
 * R2 bucket has no such object. Returns undefined when the primary URL already
 * points at `public/`, or when the input is an absolute or inline URL.
 */
export function getMediaFallbackUrl(path?: string): string | undefined {
  const trimmed = path?.trim();
  if (!trimmed) return undefined;
  if (isVerbatimUrl(trimmed) || trimmed.startsWith("/")) return undefined;

  const localPath = `/${storageKey(trimmed)}`;
  return getMediaUrl(trimmed) === localPath ? undefined : localPath;
}
