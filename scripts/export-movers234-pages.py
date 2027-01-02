#!/usr/bin/env python3
"""Exports clean PDF-first reference pages and audio for Cambridge A1 Movers 2, 3, and 4
(9 tests: mv2-01..03, mv3-01..03, mv4-01..03) and generates canonical R2 Asset Registry
manifests in work/movers/manifests/.

Also exports compact inspection contact sheets for l-p3 (top-to-bottom order),
rw-p3 Q6 (title options), and rw-p4 (3-word options) into work/movers/inspect/.

Usage:
  python scripts/export-movers234-pages.py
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
SRC_ROOT = ROOT / "work" / "movers" / "source"
INSPECT_DIR = ROOT / "work" / "movers" / "inspect"
PUBLIC_ROOT = ROOT / "public"
MANIFEST_DIR = ROOT / "work" / "movers" / "manifests"

MAX_WIDTH = 1200
JPEG_QUALITY = 84

# Exact 1-based page mappings verified from PDF contact sheets
# (accounting for blank pages in Movers 3 and Movers 4).
EXAMS = [
    # Movers 2 (no blank pages inside tests)
    {
        "examId": "mv2-01",
        "pdf": SRC_ROOT / "movers-2" / "cambridge-english-movers-2-SB.pdf",
        "audio": SRC_ROOT / "movers-2" / "Movers-2-1.m4a",
        "parts": [
            ("l-p1", [5], "part_scene"),
            ("l-p2", [6], "part_scene"),
            ("l-p3", [7, 8], "part_scene"),
            ("l-p4", [9, 10], "part_scene"),
            ("l-p5", [11], "part_scene"),
            ("rw-p1", [12, 13], "part_scene"),
            ("rw-p2", [14, 15], "part_scene"),
            ("rw-p3", [16, 17], "word_bank"),
            ("rw-p4", [18, 19], "part_scene"),
            ("rw-p5", [20, 21, 22], "part_scene"),
            ("rw-p6", [23, 24], "part_scene"),
        ],
    },
    {
        "examId": "mv2-02",
        "pdf": SRC_ROOT / "movers-2" / "cambridge-english-movers-2-SB.pdf",
        "audio": SRC_ROOT / "movers-2" / "Movers-2-2.m4a",
        "parts": [
            ("l-p1", [25], "part_scene"),
            ("l-p2", [26], "part_scene"),
            ("l-p3", [27, 28], "part_scene"),
            ("l-p4", [29, 30], "part_scene"),
            ("l-p5", [31], "part_scene"),
            ("rw-p1", [32, 33], "part_scene"),
            ("rw-p2", [34, 35], "part_scene"),
            ("rw-p3", [36, 37], "word_bank"),
            ("rw-p4", [38, 39], "part_scene"),
            ("rw-p5", [40, 41, 42], "part_scene"),
            ("rw-p6", [43, 44], "part_scene"),
        ],
    },
    {
        "examId": "mv2-03",
        "pdf": SRC_ROOT / "movers-2" / "cambridge-english-movers-2-SB.pdf",
        "audio": SRC_ROOT / "movers-2" / "Movers-2-3.m4a",
        "parts": [
            ("l-p1", [45], "part_scene"),
            ("l-p2", [46], "part_scene"),
            ("l-p3", [47, 48], "part_scene"),
            ("l-p4", [49, 50], "part_scene"),
            ("l-p5", [51], "part_scene"),
            ("rw-p1", [52, 53], "part_scene"),
            ("rw-p2", [54, 55], "part_scene"),
            ("rw-p3", [56, 57], "word_bank"),
            ("rw-p4", [58, 59], "part_scene"),
            ("rw-p5", [60, 61, 62], "part_scene"),
            ("rw-p6", [63, 64], "part_scene"),
        ],
    },
    # Movers 3 (blank pages at p.11, p.23, p.33, p.45)
    {
        "examId": "mv3-01",
        "pdf": SRC_ROOT / "movers-3" / "movers-3-2019.pdf",
        "audio": SRC_ROOT / "movers-3" / "Movers-3-1.m4a",
        "parts": [
            ("l-p1", [4], "part_scene"),
            ("l-p2", [5], "part_scene"),
            ("l-p3", [6, 7], "part_scene"),
            ("l-p4", [8, 9], "part_scene"),
            ("l-p5", [10], "part_scene"),
            ("rw-p1", [12, 13], "part_scene"),
            ("rw-p2", [14, 15], "part_scene"),
            ("rw-p3", [16, 17], "word_bank"),
            ("rw-p4", [18, 19], "part_scene"),
            ("rw-p5", [20, 21, 22], "part_scene"),
            ("rw-p6", [24, 25], "part_scene"),
        ],
    },
    {
        "examId": "mv3-02",
        "pdf": SRC_ROOT / "movers-3" / "movers-3-2019.pdf",
        "audio": SRC_ROOT / "movers-3" / "Movers-3-2.m4a",
        "parts": [
            ("l-p1", [26], "part_scene"),
            ("l-p2", [27], "part_scene"),
            ("l-p3", [28, 29], "part_scene"),
            ("l-p4", [30, 31], "part_scene"),
            ("l-p5", [32], "part_scene"),
            ("rw-p1", [34, 35], "part_scene"),
            ("rw-p2", [36, 37], "part_scene"),
            ("rw-p3", [38, 39], "word_bank"),
            ("rw-p4", [40, 41], "part_scene"),
            ("rw-p5", [42, 43, 44], "part_scene"),
            ("rw-p6", [46, 47], "part_scene"),
        ],
    },
    {
        "examId": "mv3-03",
        "pdf": SRC_ROOT / "movers-3" / "movers-3-2019.pdf",
        "audio": SRC_ROOT / "movers-3" / "Movers-3-3.m4a",
        "parts": [
            ("l-p1", [48], "part_scene"),
            ("l-p2", [49], "part_scene"),
            ("l-p3", [50, 51], "part_scene"),
            ("l-p4", [52, 53], "part_scene"),
            ("l-p5", [54], "part_scene"),
            ("rw-p1", [55, 56], "part_scene"),
            ("rw-p2", [57, 58], "part_scene"),
            ("rw-p3", [59, 60], "word_bank"),
            ("rw-p4", [61, 62], "part_scene"),
            ("rw-p5", [63, 64, 65], "part_scene"),
            ("rw-p6", [66, 67], "part_scene"),
        ],
    },
    # Movers 4 (blank pages at p.52, p.64)
    {
        "examId": "mv4-01",
        "pdf": SRC_ROOT / "movers-4" / "Movers-4.pdf",
        "audio": SRC_ROOT / "movers-4" / "Movers-4-1.m4a",
        "parts": [
            ("l-p1", [5], "part_scene"),
            ("l-p2", [6], "part_scene"),
            ("l-p3", [7, 8], "part_scene"),
            ("l-p4", [9, 10], "part_scene"),
            ("l-p5", [11], "part_scene"),
            ("rw-p1", [12, 13], "part_scene"),
            ("rw-p2", [14, 15], "part_scene"),
            ("rw-p3", [16, 17], "word_bank"),
            ("rw-p4", [18, 19], "part_scene"),
            ("rw-p5", [20, 21, 22], "part_scene"),
            ("rw-p6", [23, 24], "part_scene"),
        ],
    },
    {
        "examId": "mv4-02",
        "pdf": SRC_ROOT / "movers-4" / "Movers-4.pdf",
        "audio": SRC_ROOT / "movers-4" / "Movers-4-2.m4a",
        "parts": [
            ("l-p1", [25], "part_scene"),
            ("l-p2", [26], "part_scene"),
            ("l-p3", [27, 28], "part_scene"),
            ("l-p4", [29, 30], "part_scene"),
            ("l-p5", [31], "part_scene"),
            ("rw-p1", [32, 33], "part_scene"),
            ("rw-p2", [34, 35], "part_scene"),
            ("rw-p3", [36, 37], "word_bank"),
            ("rw-p4", [38, 39], "part_scene"),
            ("rw-p5", [40, 41, 42], "part_scene"),
            ("rw-p6", [43, 44], "part_scene"),
        ],
    },
    {
        "examId": "mv4-03",
        "pdf": SRC_ROOT / "movers-4" / "Movers-4.pdf",
        "audio": SRC_ROOT / "movers-4" / "Movers-4-3.m4a",
        "parts": [
            ("l-p1", [45], "part_scene"),
            ("l-p2", [46], "part_scene"),
            ("l-p3", [47, 48], "part_scene"),
            ("l-p4", [49, 50], "part_scene"),
            ("l-p5", [51], "part_scene"),
            ("rw-p1", [53, 54], "part_scene"),
            ("rw-p2", [55, 56], "part_scene"),
            ("rw-p3", [57, 58], "word_bank"),
            ("rw-p4", [59, 60], "part_scene"),
            ("rw-p5", [61, 62, 63], "part_scene"),
            ("rw-p6", [65, 66], "part_scene"),
        ],
    },
]


def extract_clean_page(doc: pymupdf.Document, page_num_1based: int) -> Image.Image:
    """Extracts high-res rendered page image."""
    page = doc[page_num_1based - 1]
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


def build_grid(tiles: list[tuple[str, Image.Image]], cols: int, tile_w: int, tile_h: int, dest: Path) -> None:
    rows = (len(tiles) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tile_w, rows * (tile_h + 28)), (255, 255, 255))
    draw = ImageDraw.Draw(sheet)
    for idx, (label, im) in enumerate(tiles):
        r, c = divmod(idx, cols)
        copy = im.copy()
        copy.thumbnail((tile_w - 8, tile_h - 8))
        x = c * tile_w + (tile_w - copy.width) // 2
        y = r * (tile_h + 28) + 28 + (tile_h - copy.height) // 2
        sheet.paste(copy, (x, y))
        draw.rectangle([c * tile_w, r * (tile_h + 28), (c + 1) * tile_w - 1, r * (tile_h + 28) + 26], fill=(20, 20, 20))
        draw.text((c * tile_w + 8, r * (tile_h + 28) + 6), label, fill=(255, 255, 255))
    sheet.save(str(dest), quality=88)


def main() -> None:
    MANIFEST_DIR.mkdir(parents=True, exist_ok=True)
    INSPECT_DIR.mkdir(parents=True, exist_ok=True)

    docs: dict[Path, pymupdf.Document] = {}
    lp3_tiles: list[tuple[str, Image.Image]] = []
    rwp3_q6_tiles: list[tuple[str, Image.Image]] = []
    rwp4_opt_tiles: list[tuple[str, Image.Image]] = []

    for spec in EXAMS:
        exam_id = spec["examId"]
        pdf_path: Path = spec["pdf"]
        audio_src: Path = spec["audio"]
        if pdf_path not in docs:
            docs[pdf_path] = pymupdf.open(str(pdf_path))
        doc = docs[pdf_path]

        pages_dir = PUBLIC_ROOT / "movers" / exam_id / "pages"
        pages_dir.mkdir(parents=True, exist_ok=True)

        assets = []

        # 1. Copy audio file
        audio_rel = f"movers/{exam_id}/{audio_src.name}"
        audio_dest = PUBLIC_ROOT / audio_rel
        shutil.copy2(audio_src, audio_dest)
        assets.append({
            "id": audio_rel,
            "objectKey": audio_rel,
            "localPath": f"public/{audio_rel}",
            "examId": exam_id,
            "level": "movers",
            "role": "audio",
            "mimeType": "audio/mp4",
            "byteSize": audio_dest.stat().st_size,
            "sha256": sha256_file(audio_dest),
            "verified": False,
        })

        # 2. Export part images
        for part_id, page_nums, role in spec["parts"]:
            raw_pages = [extract_clean_page(doc, p) for p in page_nums]
            resized = [resize_to_max_width(im) for im in raw_pages]
            combined = stitch_vertical(resized)

            # Capture compact inspection crops for exact transcription
            if part_id == "l-p3":
                lp3_tiles.append((f"{exam_id} l-p3 p.{page_nums[0]}", raw_pages[0]))
            elif part_id == "rw-p3":
                p2 = raw_pages[1]
                crop = p2.crop((0, int(p2.height * 0.65), p2.width, p2.height))
                rwp3_q6_tiles.append((f"{exam_id} rw-p3 Q6 p.{page_nums[1]}", crop))
            elif part_id == "rw-p4":
                rwp4_opt_tiles.append((f"{exam_id} rw-p4 opts p.{page_nums[1]}", raw_pages[1]))

            rel_key = f"movers/{exam_id}/pages/{part_id}.jpg"
            dest = PUBLIC_ROOT / rel_key
            combined.save(str(dest), format="JPEG", quality=JPEG_QUALITY, optimize=True)

            assets.append({
                "id": rel_key,
                "objectKey": rel_key,
                "localPath": f"public/{rel_key}",
                "examId": exam_id,
                "level": "movers",
                "partId": part_id,
                "role": role,
                "mimeType": "image/jpeg",
                "width": combined.width,
                "height": combined.height,
                "byteSize": dest.stat().st_size,
                "sha256": sha256_file(dest),
                "sourcePages": page_nums,
                "verified": False,
            })

        manifest = {
            "examId": exam_id,
            "level": "movers",
            "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "sourcePdf": str(pdf_path.relative_to(ROOT)).replace("\\", "/"),
            "assets": assets,
        }
        manifest_path = MANIFEST_DIR / f"{exam_id}.manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"[export] {exam_id}: {len(assets)} assets -> {manifest_path.relative_to(ROOT)}")

    build_grid(lp3_tiles, cols=3, tile_w=520, tile_h=720, dest=INSPECT_DIR / "all-lp3-order.jpg")
    build_grid(rwp3_q6_tiles, cols=3, tile_w=520, tile_h=280, dest=INSPECT_DIR / "all-rwp3-q6.jpg")
    build_grid(rwp4_opt_tiles, cols=3, tile_w=520, tile_h=720, dest=INSPECT_DIR / "all-rwp4-opts.jpg")
    print("[inspect] generated all-lp3-order.jpg, all-rwp3-q6.jpg, all-rwp4-opts.jpg")


if __name__ == "__main__":
    main()
