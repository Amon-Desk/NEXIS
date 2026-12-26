#!/usr/bin/env python3
"""Exports clean, watermark-free PDF-first reference pages for Cambridge A2 Key
for Schools 1 (2020) — Tests 1 to 4 — and generates canonical Asset Registry
manifests for R2 upload and deterministic exam compilation.

Usage:
  python scripts/export-ket-pages.py
"""
from __future__ import annotations

import datetime
import hashlib
import io
import json
from pathlib import Path
import pymupdf
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PDF_PATH = ROOT / "raw images" / "KET 1(2020).pdf"
PUBLIC_ROOT = ROOT / "public"
MANIFEST_DIR = ROOT / "work" / "ket" / "manifests"

MAX_WIDTH = 1200
JPEG_QUALITY = 84

# Exact 1-based start page for each Test in KET 1(2020).pdf (16 pages per test)
TESTS = [
    {"examId": "ket1-01", "basePage": 8},
    {"examId": "ket1-02", "basePage": 24},
    {"examId": "ket1-03", "basePage": 40},
    {"examId": "ket1-04", "basePage": 56},
]

# Relative 0-based page offsets from basePage for every KET 2020 part (12 parts).
PART_PAGE_OFFSETS: list[tuple[str, list[int], str]] = [
    ("rw-p1", [0, 1], "part_scene"),
    ("rw-p2", [2, 3], "part_scene"),
    ("rw-p3", [4, 5], "part_scene"),
    ("rw-p4", [6], "part_scene"),
    ("rw-p5", [7], "part_scene"),
    ("rw-p6", [8], "part_scene"),
    ("rw-p7", [9], "part_scene"),
    ("l-p1", [10, 11], "part_scene"),
    ("l-p2", [12], "part_scene"),
    ("l-p3", [13], "part_scene"),
    ("l-p4", [14], "part_scene"),
    ("l-p5", [15], "part_scene"),
]


def extract_clean_page(doc: pymupdf.Document, page_num_1based: int) -> Image.Image:
    """Extracts the native embedded scan image (skipping overlay watermarks)."""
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

    MANIFEST_DIR.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(str(PDF_PATH))

    for spec in TESTS:
        exam_id = spec["examId"]
        base = spec["basePage"]
        out_dir = PUBLIC_ROOT / "ket" / exam_id / "pages"
        out_dir.mkdir(parents=True, exist_ok=True)

        assets = []
        for part_id, offsets, role in PART_PAGE_OFFSETS:
            pages = [resize_to_max_width(extract_clean_page(doc, base + off)) for off in offsets]
            combined = stitch_vertical(pages)
            rel_key = f"ket/{exam_id}/pages/{part_id}.jpg"
            dest = PUBLIC_ROOT / rel_key
            combined.save(str(dest), format="JPEG", quality=JPEG_QUALITY, optimize=True)
            size_bytes = dest.stat().st_size

            assets.append({
                "id": rel_key,
                "objectKey": rel_key,
                "localPath": f"public/{rel_key}",
                "examId": exam_id,
                "level": "ket",
                "partId": part_id,
                "role": role,
                "mimeType": "image/jpeg",
                "width": combined.width,
                "height": combined.height,
                "byteSize": size_bytes,
                "sha256": sha256_file(dest),
                "sourcePages": [base + off for off in offsets],
                "verified": False,
            })

        manifest = {
            "examId": exam_id,
            "level": "ket",
            "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "sourcePdf": "raw images/KET 1(2020).pdf",
            "assets": assets,
        }
        manifest_path = MANIFEST_DIR / f"{exam_id}.manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"[export] {exam_id}: exported {len(assets)} page images -> {manifest_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
