"use client";

import type { ImageCrop, ImageSize } from "@/types/exam";
import CroppedImage from "./CroppedImage";

interface BookThumbProps {
  path: string;
  crop?: ImageCrop;
  size?: ImageSize;
  ordinal: number;
  zoomable?: boolean;
}

/** Small book picture of one row; tap it to open the zoom lightbox. */
export default function BookThumb({
  path,
  crop,
  size,
  ordinal,
  zoomable = true,
}: BookThumbProps) {
  return (
    <div className="w-16 shrink-0 sm:w-20">
      <CroppedImage
        path={path}
        alt={`Picture for question ${ordinal}`}
        crop={crop}
        naturalSize={size}
        zoomable={zoomable}
        zoomTrigger="image"
        compact
        className="w-full"
      />
    </div>
  );
}
