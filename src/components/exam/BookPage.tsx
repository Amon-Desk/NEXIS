"use client";

import type { ImageCrop, ImageSize } from "@/types/exam";
import CroppedImage from "./CroppedImage";

export interface BookPictureProps {
  path?: string;
  alt: string;
  crop?: ImageCrop;
  size?: ImageSize;
  zoomable?: boolean;
}

/** Desktop book page: full column width, tap the picture to zoom. */
export function BookPagePane({
  path,
  alt,
  crop,
  size,
  zoomable = true,
}: BookPictureProps) {
  if (!path) return null;
  return (
    <CroppedImage
      path={path}
      alt={alt}
      crop={crop}
      naturalSize={size}
      zoomable={zoomable}
      zoomTrigger="image"
      className="w-full"
    />
  );
}

/** Mobile book page pinned above the sheet; zoom opens from its corner. */
export function PinnedBookStrip({
  path,
  alt,
  crop,
  size,
  zoomable = true,
  heightClass = "h-[34dvh]",
}: BookPictureProps & { heightClass?: string }) {
  if (!path) return null;
  return (
    <div className="sticky top-0 z-20 -mx-3 border-b border-zinc-800 bg-zinc-950/95 px-3 py-2 backdrop-blur-sm sm:-mx-6 sm:px-6 lg:hidden">
      <div
        className={`mx-auto flex w-full items-center justify-center overflow-hidden ${heightClass}`}
      >
        <CroppedImage
          path={path}
          alt={alt}
          crop={crop}
          naturalSize={size}
          zoomable={zoomable}
          zoomTrigger="button"
          fit="height"
          className="max-w-full"
        />
      </div>
    </div>
  );
}
