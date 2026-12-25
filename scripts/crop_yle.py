"""Universal percentage-based cropper for scanned Cambridge YLE PDFs.

Usage:
  py -3 scripts/crop_yle.py ^
    --pdf "raw images/cambridge_english_starters_1_SB_2018.pdf" ^
    --template scripts/templates/starters-2018.json ^
    --start-page 5 ^
    --out public/starters/st-01-cropped
"""

import argparse
import json
import os
import pymupdf
from PIL import Image


def crop_exam(pdf_path: str, template_path: str, start_page: int, out_dir: str, zoom: float = 2.0, quality: int = 88):
    with open(template_path, "r", encoding="utf-8") as f:
        tpl = json.load(f)

    doc = pymupdf.open(pdf_path)
    mat = pymupdf.Matrix(zoom, zoom)
    cache = {}
    count = 0

    for part_id, regions in tpl["parts"].items():
        part_dir = os.path.join(out_dir, part_id)
        os.makedirs(part_dir, exist_ok=True)
        for name, spec in regions.items():
            page_num = start_page + spec["pageOffset"]
            if page_num < 1 or page_num > len(doc):
                print(f"[SKIP] {part_id}/{name}: page {page_num} out of range")
                continue
            if page_num not in cache:
                pix = doc[page_num - 1].get_pixmap(matrix=mat)
                cache[page_num] = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)

            im = cache[page_num]
            w, h = im.size
            x1 = int(w * spec["x"] / 100.0)
            y1 = int(h * spec["y"] / 100.0)
            x2 = int(w * (spec["x"] + spec["w"]) / 100.0)
            y2 = int(h * (spec["y"] + spec["h"]) / 100.0)

            out_path = os.path.join(part_dir, f"{name}.jpg")
            im.crop((x1, y1, x2, y2)).save(out_path, "JPEG", quality=quality, optimize=True)
            count += 1

    doc.close()
    print(f"Done: exported {count} cropped images to {out_dir}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", required=True)
    ap.add_argument("--template", required=True)
    ap.add_argument("--start-page", type=int, required=True, help="1-indexed first page of the test (e.g. 5 for st-01)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--zoom", type=float, default=2.0)
    ap.add_argument("--quality", type=int, default=88)
    args = ap.parse_args()
    crop_exam(args.pdf, args.template, args.start_page, args.out, args.zoom, args.quality)
