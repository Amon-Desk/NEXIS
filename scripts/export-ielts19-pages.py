#!/usr/bin/env python3
"""Exports clean PDF reference pages and copies per-part MP3 audio for
Cambridge IELTS Academic 19 (Tests 1 to 4: ie19-1 .. ie19-4), generating
Asset Registry manifests for R2 upload and exam compilation.

Usage:
  python scripts/export-ielts19-pages.py
"""
from __future__ import annotations

import datetime
import hashlib
import io
import json
import shutil
from pathlib import Path
import pymupdf
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PDF_PATH = ROOT / "raw images" / "IELTS 19" / "IELTS 19.pdf"
AUDIO_SRC_DIR = ROOT / "raw images" / "IELTS 19 Audio"
PUBLIC_ROOT = ROOT / "public"
MANIFEST_DIR = ROOT / "work" / "ielts" / "manifests"

MAX_WIDTH = 1200
JPEG_QUALITY = 84

# Exact 1-based PDF page numbers for every part of Tests 1-4 (9 parts each).
TESTS: list[dict] = [
    {
        "testNum": 1,
        "examId": "ie19-1",
        "parts": [
            ("l-p1", [9]),
            ("l-p2", [10, 11]),
            ("l-p3", [12, 13]),
            ("l-p4", [14]),
            ("r-p1", [15, 16, 17, 18]),
            ("r-p2", [19, 20, 21, 22, 23]),
            ("r-p3", [24, 25, 26, 27, 28]),
            ("w-t1", [29]),
            ("w-t2", [30]),
        ],
    },
    {
        "testNum": 2,
        "examId": "ie19-2",
        "parts": [
            ("l-p1", [32]),
            ("l-p2", [33, 34]),
            ("l-p3", [35, 36]),
            ("l-p4", [37]),
            ("r-p1", [38, 39, 40, 41]),
            ("r-p2", [42, 43, 44, 45]),
            ("r-p3", [46, 47, 48, 49, 50]),
            ("w-t1", [51]),
            ("w-t2", [52]),
        ],
    },
    {
        "testNum": 3,
        "examId": "ie19-3",
        "parts": [
            ("l-p1", [54]),
            ("l-p2", [55, 56]),
            ("l-p3", [57, 58]),
            ("l-p4", [59]),
            ("r-p1", [60, 61, 62, 63]),
            ("r-p2", [64, 65, 66, 67, 68]),
            ("r-p3", [69, 70, 71, 72, 73]),
            ("w-t1", [74]),
            ("w-t2", [75]),
        ],
    },
    {
        "testNum": 4,
        "examId": "ie19-4",
        "parts": [
            ("l-p1", [77]),
            ("l-p2", [78, 79]),
            ("l-p3", [80, 81]),
            ("l-p4", [82]),
            ("r-p1", [83, 84, 85, 86]),
            ("r-p2", [87, 88, 89, 90]),
            ("r-p3", [91, 92, 93, 94]),
            ("w-t1", [95]),
            ("w-t2", [96]),
        ],
    },
]


def extract_clean_page(doc: pymupdf.Document, page_num_1based: int) -> Image.Image:
    """Extracts the native embedded scan image (or renders at 2x fallback)."""
    page = doc[page_num_1based - 1]
    imgs = page.get_images(full=True)
    if imgs:
        best = max(imgs, key=lambda item: item[2] * item[3])
        if best[2] >= 900 and best[3] >= 1200:
            raw = doc.extract_image(best[0])["image"]
            return Image.open(io.BytesIO(raw)).convert("RGB")
    pix = page.get_pixmap(matrix=pymupdf.Matrix(2.0, 2.0))
    return Image.frombytes("RGB", [pix.width, pix.height], pix.samples)


def resize_to_max_width(im: Image.Image, max_w: int = MAX_WIDTH) -> Image.Image:
    if im.width <= max_w:
        return im
    ratio = max_w / float(im.width)
    return im.resize((max_w, int(round(im.height * ratio))), Image.Resampling.LANCZOS)


def stitch_vertical(images: list[Image.Image]) -> Image.Image:
    if len(images) == 1:
        return images[0]
    width = max(im.width for im in images)
    gap = 12
    total_h = sum(im.height for im in images) + gap * (len(images) - 1)
    canvas = Image.new("RGB", (width, total_h), (242, 242, 242))
    draw = ImageDraw.Draw(canvas)
    y = 0
    for idx, im in enumerate(images):
        x = (width - im.width) // 2
        canvas.paste(im, (x, y))
        y += im.height
        if idx < len(images) - 1:
            draw.line([(0, y + gap // 2), (width, y + gap // 2)], fill=(200, 200, 200), width=2)
            y += gap
    return canvas


def sha256_file(file_path: Path) -> str:
    h = hashlib.sha256()
    with file_path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    if not PDF_PATH.is_file():
        raise SystemExit(f"PDF not found: {PDF_PATH}")
    if not AUDIO_SRC_DIR.is_dir():
        raise SystemExit(f"Audio folder not found: {AUDIO_SRC_DIR}")

    MANIFEST_DIR.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(str(PDF_PATH))

    for spec in TESTS:
        test_num = spec["testNum"]
        exam_id = spec["examId"]
        pages_dir = PUBLIC_ROOT / "ielts" / exam_id / "pages"
        audio_dir = PUBLIC_ROOT / "ielts" / exam_id / "audio"
        pages_dir.mkdir(parents=True, exist_ok=True)
        audio_dir.mkdir(parents=True, exist_ok=True)

        assets = []

        # 1. Export stitched page JPEGs per part
        for part_id, page_nums in spec["parts"]:
            pages = [resize_to_max_width(extract_clean_page(doc, p)) for p in page_nums]
            combined = stitch_vertical(pages)
            rel_key = f"ielts/{exam_id}/pages/{part_id}.jpg"
            dest = PUBLIC_ROOT / rel_key
            combined.save(str(dest), format="JPEG", quality=JPEG_QUALITY, optimize=True)
            assets.append(
                {
                    "partId": part_id,
                    "role": "part_scene",
                    "objectKey": rel_key,
                    "localPath": f"public/{rel_key}",
                    "mimeType": "image/jpeg",
                    "width": combined.width,
                    "height": combined.height,
                    "sizeBytes": dest.stat().st_size,
                    "sha256": sha256_file(dest),
                    "verified": False,
                }
            )

        # 2. Copy per-part Listening MP3 audio
        for p_idx in range(1, 5):
            src_audio = AUDIO_SRC_DIR / f"Test{test_num} Part{p_idx}.mp3"
            if not src_audio.is_file():
                raise SystemExit(f"Missing audio file: {src_audio}")
            rel_audio = f"ielts/{exam_id}/audio/l-p{p_idx}.mp3"
            dest_audio = PUBLIC_ROOT / rel_audio
            shutil.copy2(src_audio, dest_audio)
            assets.append(
                {
                    "partId": f"l-p{p_idx}",
                    "role": "part_audio",
                    "objectKey": rel_audio,
                    "localPath": f"public/{rel_audio}",
                    "mimeType": "audio/mpeg",
                    "sizeBytes": dest_audio.stat().st_size,
                    "sha256": sha256_file(dest_audio),
                    "verified": False,
                }
            )

        manifest = {
            "examId": exam_id,
            "level": "ielts",
            "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "assets": assets,
        }
        manifest_path = MANIFEST_DIR / f"{exam_id}.manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"[OK] {exam_id}: exported {len(spec['parts'])} page sheets + 4 audio files -> {manifest_path.name}")


if __name__ == "__main__":
    main()
