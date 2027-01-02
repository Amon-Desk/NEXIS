#!/usr/bin/env python3
"""Exports clean PDF-first reference pages and concatenated MP3 audio for
Cambridge Preliminary English Test 5 (PET 5) — Tests 1 to 4 — and generates
canonical Asset Registry manifests for R2 upload and deterministic compilation.

Usage:
  python scripts/export-pet5-pages.py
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
SOURCE_DIR = ROOT / "work" / "pet" / "source"
AUDIO_DIR = SOURCE_DIR / "pet5-audio"
PDF_PATH = SOURCE_DIR / "PET 5.pdf"
PUBLIC_ROOT = ROOT / "public"
MANIFEST_DIR = ROOT / "work" / "pet" / "manifests"

MAX_WIDTH = 1200
JPEG_QUALITY = 84

# Exact 1-based PDF pages per part for each PET 5 Test.
# Note: Test 4 has an 8-page Speaking colour insert on PDF pages 82-89
# between Reading Part 5 (p.81) and Writing Part 1 (p.90).
TESTS = [
    {
        "examId": "pet5-01",
        "audioOut": "PET5-1.mp3",
        "audioTracks": ["cd1_01.mp3", "cd1_02.mp3", "cd1_03.mp3", "cd1_04.mp3"],
        "parts": [
            ("r-p1", [13, 14]),
            ("r-p2", [15, 16]),
            ("r-p3", [17, 18]),
            ("r-p4", [19, 20]),
            ("r-p5", [21]),
            ("w-p1", [22]),
            ("w-p2", [23]),
            ("w-p3", [24]),
            ("l-p1", [25, 26, 27]),
            ("l-p2", [28, 29]),
            ("l-p3", [30]),
            ("l-p4", [31]),
        ],
    },
    {
        "examId": "pet5-02",
        "audioOut": "PET5-2.mp3",
        "audioTracks": ["cd1_05.mp3", "cd1_06.mp3", "cd1_07.mp3", "cd1_08.mp3"],
        "parts": [
            ("r-p1", [33, 34]),
            ("r-p2", [35, 36]),
            ("r-p3", [37, 38]),
            ("r-p4", [39, 40]),
            ("r-p5", [41]),
            ("w-p1", [42]),
            ("w-p2", [43]),
            ("w-p3", [44]),
            ("l-p1", [45, 46, 47]),
            ("l-p2", [48, 49]),
            ("l-p3", [50]),
            ("l-p4", [51]),
        ],
    },
    {
        "examId": "pet5-03",
        "audioOut": "PET5-3.mp3",
        "audioTracks": ["cd2_01.mp3", "cd2_02.mp3", "cd2_03.mp3", "cd2_04.mp3"],
        "parts": [
            ("r-p1", [53, 54]),
            ("r-p2", [55, 56]),
            ("r-p3", [57, 58]),
            ("r-p4", [59, 60]),
            ("r-p5", [61]),
            ("w-p1", [62]),
            ("w-p2", [63]),
            ("w-p3", [64]),
            ("l-p1", [65, 66, 67]),
            ("l-p2", [68, 69]),
            ("l-p3", [70]),
            ("l-p4", [71]),
        ],
    },
    {
        "examId": "pet5-04",
        "audioOut": "PET5-4.mp3",
        "audioTracks": ["cd2_05.mp3", "cd2_06.mp3", "cd2_07.mp3", "cd2_08.mp3"],
        "parts": [
            ("r-p1", [73, 74]),
            ("r-p2", [75, 76]),
            ("r-p3", [77, 78]),
            ("r-p4", [79, 80]),
            ("r-p5", [81]),
            ("w-p1", [90]),
            ("w-p2", [91]),
            ("w-p3", [92]),
            ("l-p1", [93, 94, 95]),
            ("l-p2", [96, 97]),
            ("l-p3", [98]),
            ("l-p4", [99]),
        ],
    },
]


def strip_mp3_tags(data: bytes) -> bytes:
    """Strips leading ID3v2 and trailing ID3v1 tags so MP3 frames concatenate cleanly."""
    start = 0
    if len(data) >= 10 and data[:3] == b"ID3":
        tag_size = (
            ((data[6] & 0x7F) << 21)
            | ((data[7] & 0x7F) << 14)
            | ((data[8] & 0x7F) << 7)
            | (data[9] & 0x7F)
        )
        start = 10 + tag_size
    end = len(data)
    if end - start >= 128 and data[end - 128 : end - 125] == b"TAG":
        end -= 128
    return data[start:end]


def concat_mp3_tracks(track_paths: list[Path], out_path: Path) -> None:
    chunks = []
    for tp in track_paths:
        if not tp.is_file():
            raise SystemExit(f"Audio track not found: {tp}")
        chunks.append(strip_mp3_tags(tp.read_bytes()))
    out_path.write_bytes(b"".join(chunks))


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
        audio_name = spec["audioOut"]
        exam_pub_dir = PUBLIC_ROOT / "pet" / exam_id
        pages_dir = exam_pub_dir / "pages"
        pages_dir.mkdir(parents=True, exist_ok=True)

        assets = []

        # 1. Concatenate 4 MP3 tracks into one exam-level MP3 file
        audio_rel_key = f"pet/{exam_id}/{audio_name}"
        audio_dest = PUBLIC_ROOT / audio_rel_key
        track_paths = [AUDIO_DIR / t for t in spec["audioTracks"]]
        concat_mp3_tracks(track_paths, audio_dest)
        assets.append({
            "id": audio_rel_key,
            "objectKey": audio_rel_key,
            "localPath": f"public/{audio_rel_key}",
            "examId": exam_id,
            "level": "pet",
            "role": "audio",
            "mimeType": "audio/mpeg",
            "byteSize": audio_dest.stat().st_size,
            "sha256": sha256_file(audio_dest),
            "verified": False,
        })

        # 2. Export stitched part scene images
        for part_id, page_nums in spec["parts"]:
            pages = [resize_to_max_width(extract_clean_page(doc, p)) for p in page_nums]
            combined = stitch_vertical(pages)
            rel_key = f"pet/{exam_id}/pages/{part_id}.jpg"
            dest = PUBLIC_ROOT / rel_key
            combined.save(str(dest), format="JPEG", quality=JPEG_QUALITY, optimize=True)
            size_bytes = dest.stat().st_size

            assets.append({
                "id": rel_key,
                "objectKey": rel_key,
                "localPath": f"public/{rel_key}",
                "examId": exam_id,
                "level": "pet",
                "partId": part_id,
                "role": "part_scene",
                "mimeType": "image/jpeg",
                "width": combined.width,
                "height": combined.height,
                "byteSize": size_bytes,
                "sha256": sha256_file(dest),
                "sourcePages": page_nums,
                "verified": False,
            })

        manifest = {
            "examId": exam_id,
            "level": "pet",
            "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "sourcePdf": "work/pet/source/PET 5.pdf",
            "assets": assets,
        }
        manifest_path = MANIFEST_DIR / f"{exam_id}.manifest.json"
        manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"[export] {exam_id}: exported {len(assets)} assets -> {manifest_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
