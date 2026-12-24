"use client";

import { useState, type ComponentProps } from "react";
import { getMediaFallbackUrl, getMediaUrl } from "@/lib/media";

interface MediaImageProps extends Omit<ComponentProps<"img">, "src"> {
  /** Storage key, root-relative `public/` path or absolute URL. */
  path?: string | undefined;
  alt: string;
}

/**
 * `<img>` for exam media. `path` goes through `getMediaUrl`, and a key the R2
 * bucket does not carry yet retries the bundled `public/` copy once, so a
 * half-uploaded bucket never leaves a broken picture on the exam page. Every
 * other prop (`ref`, `onLoad`, `style`, `className`, …) reaches the element.
 */
export default function MediaImage({
  path,
  alt,
  onError,
  ...rest
}: MediaImageProps) {
  const resolved = getMediaUrl(path);
  const fallback = getMediaFallbackUrl(path);
  // Keyed by URL so a new path always starts again on the primary URL.
  const [retriedUrl, setRetriedUrl] = useState<string | null>(null);
  const useFallback = Boolean(fallback) && retriedUrl === resolved;
  const src = useFallback ? fallback : resolved;

  if (!src) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...rest}
      src={src}
      alt={alt}
      onError={(event) => {
        if (fallback && !useFallback && resolved) {
          setRetriedUrl(resolved);
          return;
        }
        onError?.(event);
      }}
    />
  );
}