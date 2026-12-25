"""Universal auto-frame cropper for scanned Cambridge YLE Starters PDFs.

Detects actual picture frames via connected components in pure PIL (no OpenCV/NumPy
needed) instead of fragile hardcoded percentages. Works across different PDF editions,
odd/even margin shifts, and Test 1/2/3 automatically.

Usage:
  py -3 scripts/crop_yle.py --pdf "raw images/starters 1.pdf" --start-page 6 --out public/starters/st-01
"""

import argparse
import io
import os
import pymupdf
from PIL import Image, ImageFilter


def render_page(doc, page_num: int, zoom: float = 2.0) -> Image.Image:
    """Extracts the native clean page image (skipping overlay watermarks) if available."""
    page = doc[page_num - 1]
    imgs = page.get_images(full=True)
    if imgs:
        best = max(imgs, key=lambda x: x[2] * x[3])
        if best[2] >= 1000 and best[3] >= 1200:
            data = doc.extract_image(best[0])["image"]
            return Image.open(io.BytesIO(data)).convert("RGB")
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom))
    return Image.frombytes("RGB", [pix.width, pix.height], pix.samples)


def find_boxes(
    im: Image.Image,
    min_w: float = 0.08,
    min_h: float = 0.06,
    max_w: float = 0.95,
    max_h: float = 0.88,
    thresh: int = 215,
    dilate: int = 3,
):
    """Returns detected bounding boxes as (x0, y0, x1, y1) in original pixels."""
    orig_w, orig_h = im.size
    scale = 360.0 / orig_w
    sw, sh = int(orig_w * scale), int(orig_h * scale)
    gray = im.resize((sw, sh), Image.Resampling.BILINEAR).convert("L")
    if dilate > 1:
        gray = gray.filter(ImageFilter.MinFilter(dilate))
    px = gray.load()
    visited = bytearray(sw * sh)
    boxes = []
    for y in range(sh):
        row_off = y * sw
        for x in range(sw):
            idx = row_off + x
            if visited[idx] or px[x, y] >= thresh:
                continue
            q = [(x, y)]
            visited[idx] = 1
            x0 = x1 = x
            y0 = y1 = y
            qi = 0
            while qi < len(q):
                cx, cy = q[qi]
                qi += 1
                if cx < x0: x0 = cx
                if cx > x1: x1 = cx
                if cy < y0: y0 = cy
                if cy > y1: y1 = cy
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < sw and 0 <= ny < sh:
                        nidx = ny * sw + nx
                        if not visited[nidx] and px[nx, ny] < thresh:
                            visited[nidx] = 1
                            q.append((nx, ny))
            bw, bh = (x1 - x0 + 1) / sw, (y1 - y0 + 1) / sh
            if min_w <= bw <= max_w and min_h <= bh <= max_h:
                boxes.append((
                    int(x0 / scale),
                    int(y0 / scale),
                    int((x1 + 1) / scale),
                    int((y1 + 1) / scale),
                ))
    return boxes


def snap_to_border(im: Image.Image, box, thresh: int = 160):
    """Tightens a framed box onto its solid black top/bottom/left/right border."""
    x0, y0, x1, y1 = box
    sub = im.crop((x0, y0, x1, y1)).convert("L")
    w, h = sub.size
    px = sub.load()
    # Find top/bottom rows where >= 55% of pixels are dark (solid frame border)
    top = 0
    for y in range(int(h * 0.05)):
        dark = sum(1 for x in range(0, w, 2) if px[x, y] < thresh)
        if dark >= (w // 2) * 0.55:
            top = y
            break
    bottom = h
    for y in range(h - 1, int(h * 0.95), -1):
        dark = sum(1 for x in range(0, w, 2) if px[x, y] < thresh)
        if dark >= (w // 2) * 0.55:
            bottom = y + 1
            break
    left = 0
    for x in range(int(w * 0.15)):
        dark = sum(1 for y in range(top, bottom, 2) if px[x, y] < thresh)
        if dark >= ((bottom - top) // 2) * 0.55:
            left = x
            break
    right = w
    for x in range(w - 1, int(w * 0.85), -1):
        dark = sum(1 for y in range(top, bottom, 2) if px[x, y] < thresh)
        if dark >= ((bottom - top) // 2) * 0.55:
            right = x + 1
            break
    return (x0 + left, y0 + top, x0 + right, y0 + bottom)


def area(b):
    return max(0, b[2] - b[0]) * max(0, b[3] - b[1])


def save_crop(im: Image.Image, box, out_path: str, pad: int = 4, quality: int = 88):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    w, h = im.size
    x0 = max(0, box[0] - pad)
    y0 = max(0, box[1] - pad)
    x1 = min(w, box[2] + pad)
    y1 = min(h, box[3] + pad)
    im.crop((x0, y0, x1, y1)).save(out_path, "JPEG", quality=quality, optimize=True)


def auto_crop_starters(pdf_path: str, start_page: int, out_dir: str, zoom: float = 2.0):
    """
    Page layout for Starters 1 (2018, 14 pages per test):
      +0: L-P1 (1 large framed scene)
      +1: L-P2 (1 large framed scene; +2 is Q1-5 text page)
      +3: L-P3 page 1 (Ex + Q1 + Q2, 3x3 A/B/C boxes)
      +4: L-P3 page 2 (Q3 + Q4 + Q5, 3x3 A/B/C boxes)
      +5: L-P4 (1 large framed colouring scene)
      +6: RW-P1 page 1 (Ex1, Ex2, Q1 -> 3 boxes, take last)
      +7: RW-P1 page 2 (Q2, Q3, Q4, Q5 -> 4 boxes)
      +8: RW-P2 (1 large framed scene)
      +9: RW-P3 (6 left-column picture items: Ex + Q1..Q5)
     +10: RW-P4 (hero box + word-bank box)
     +11: RW-P5 page 1 (scene-1)
     +12: RW-P5 page 2 (scene-2, scene-3)
    """
    doc = pymupdf.open(pdf_path)
    exported = 0

    def largest_box(page_offset: int, snap: bool = True):
        im = render_page(doc, start_page + page_offset, zoom)
        boxes = find_boxes(im, min_w=0.40, min_h=0.20, max_w=0.95, max_h=0.88)
        if not boxes:
            return im, None
        b = max(boxes, key=area)
        return im, (snap_to_border(im, b) if snap else b)

    # 1. L-P1, L-P2, L-P4, RW-P2
    for part_id, offset in [("l-p1", 0), ("l-p2", 1), ("l-p4", 5), ("rw-p2", 8)]:
        im, b = largest_box(offset, snap=True)
        if b:
            save_crop(im, b, os.path.join(out_dir, part_id, "scene.jpg"), pad=2)
            exported += 1
        else:
            print(f"[WARN] {part_id}: no scene box found")

    # 2. L-P3: individual A, B, C picture boxes for Q1..Q5
    # Page +3 has Ex (row 0), Q1 (row 1), Q2 (row 2); Page +4 has Q3, Q4, Q5.
    lp3_rows = []
    for offset, skip_first_row in [(3, True), (4, False)]:
        im = render_page(doc, start_page + offset, zoom)
        w, h = im.size
        # Each option box is ~22-28% wide and ~14-21% tall
        raw = find_boxes(im, min_w=0.20, min_h=0.14, max_w=0.31, max_h=0.22)
        # Group into rows of 3 by y-center
        raw.sort(key=lambda b: (b[1] + b[3]) / 2)
        rows = []
        for b in raw:
            cy = (b[1] + b[3]) / 2
            if rows and abs(cy - rows[-1][0]) < h * 0.08:
                rows[-1][1].append(b)
            else:
                rows.append([cy, [b]])
        valid_rows = [sorted(r[1], key=lambda b: b[0]) for r in rows if len(r[1]) >= 3]
        if skip_first_row and len(valid_rows) >= 3:
            valid_rows = valid_rows[1:]
        for row in valid_rows:
            lp3_rows.append((im, row[:3]))

    for qi, (im, opts) in enumerate(lp3_rows[:5], start=1):
        for letter, b in zip(["a", "b", "c"], opts):
            save_crop(im, snap_to_border(im, b), os.path.join(out_dir, "l-p3", f"q-{qi}-{letter}.jpg"), pad=2)
            exported += 1

    # 3. RW-P1: Q1 on page +6 (3rd box), Q2..Q5 on page +7 (4 boxes)
    rwp1_items = []
    im6 = render_page(doc, start_page + 6, zoom)
    b6 = find_boxes(im6, min_w=0.25, min_h=0.14, max_w=0.45, max_h=0.28)
    b6.sort(key=lambda b: b[1])
    if b6:
        rwp1_items.append((im6, b6[-1]))  # last box is Q1 (after 2 examples)
    im7 = render_page(doc, start_page + 7, zoom)
    b7 = find_boxes(im7, min_w=0.25, min_h=0.14, max_w=0.45, max_h=0.28)
    b7.sort(key=lambda b: b[1])
    for b in b7[:4]:
        rwp1_items.append((im7, b))
    for qi, (im, b) in enumerate(rwp1_items[:5], start=1):
        save_crop(im, snap_to_border(im, b), os.path.join(out_dir, "rw-p1", f"q-{qi}.jpg"), pad=2)
        exported += 1

    # 4. RW-P3: left-column picture items on page +9 (skip Example = first)
    im9 = render_page(doc, start_page + 9, zoom)
    w9, h9 = im9.size
    b9 = find_boxes(im9, min_w=0.07, min_h=0.06, max_w=0.30, max_h=0.18)
    left_pics = [b for b in b9 if (b[0] + b[2]) / 2 < w9 * 0.45 and b[1] > h9 * 0.14]
    left_pics.sort(key=lambda b: b[1])
    if len(left_pics) >= 6:
        left_pics = left_pics[1:6]  # skip Example
    for qi, b in enumerate(left_pics[:5], start=1):
        save_crop(im9, b, os.path.join(out_dir, "rw-p3", f"q-{qi}.jpg"), pad=8)
        exported += 1

    # 5. RW-P4: hero picture + word-bank box on page +10
    im10 = render_page(doc, start_page + 10, zoom)
    w10, h10 = im10.size
    b10 = find_boxes(im10, min_w=0.25, min_h=0.12, max_w=0.88, max_h=0.35)
    b10.sort(key=lambda b: b[1])
    if len(b10) >= 2:
        hero = b10[0]
        bank = max(b10[1:], key=area)
        save_crop(im10, snap_to_border(im10, hero), os.path.join(out_dir, "rw-p4", "hero.jpg"), pad=2)
        save_crop(im10, snap_to_border(im10, bank), os.path.join(out_dir, "rw-p4", "word-bank.jpg"), pad=2)
        exported += 2

    # 6. RW-P5: scene-1 on page +11, scene-2 & scene-3 on page +12
    im11, b11 = largest_box(11, snap=True)
    if b11:
        save_crop(im11, b11, os.path.join(out_dir, "rw-p5", "scene-1.jpg"), pad=2)
        exported += 1
    im12 = render_page(doc, start_page + 12, zoom)
    b12 = find_boxes(im12, min_w=0.50, min_h=0.18, max_w=0.92, max_h=0.40)
    b12.sort(key=lambda b: b[1])
    for si, b in enumerate(b12[:2], start=2):
        save_crop(im12, snap_to_border(im12, b), os.path.join(out_dir, "rw-p5", f"scene-{si}.jpg"), pad=2)
        exported += 1

    doc.close()
    print(f"Done: auto-cropped {exported} images to {out_dir}")


def auto_crop_movers(pdf_path: str, start_page: int, out_dir: str, zoom: float = 2.0):
    """
    Auto-crops Movers (11 parts: l-p1..l-p5, rw-p1..rw-p6) by detecting
    framed scene & option boxes on each page relative to `start_page`.
    """
    doc = pymupdf.open(pdf_path)
    exported = 0

    def largest_box(page_offset: int, snap: bool = True):
        p = start_page + page_offset
        if p < 1 or p > len(doc):
            return None, None
        im = render_page(doc, p, zoom)
        boxes = find_boxes(im, min_w=0.35, min_h=0.18, max_w=0.95, max_h=0.88)
        if not boxes:
            return im, None
        b = max(boxes, key=area)
        return im, (snap_to_border(im, b) if snap else b)

    # 1. Scene-based parts: l-p1 (+0), l-p2 (+1), l-p5 (+6), rw-p6 (+17)
    for part_id, offset in [("l-p1", 0), ("l-p2", 1), ("l-p5", 6), ("rw-p6", 17)]:
        im, b = largest_box(offset, snap=True)
        if im and b:
            save_crop(im, b, os.path.join(out_dir, part_id, "scene.jpg"), pad=2)
            exported += 1

    # 2. l-p4 (5 separate 3-option picture questions across pages +4 and +5)
    lp4_rows = []
    for offset in (4, 5):
        p = start_page + offset
        if p > len(doc):
            continue
        im = render_page(doc, p, zoom)
        h = im.size[1]
        raw = find_boxes(im, min_w=0.20, min_h=0.14, max_w=0.31, max_h=0.22)
        raw.sort(key=lambda b: (b[1] + b[3]) / 2)
        rows = []
        for b in raw:
            cy = (b[1] + b[3]) / 2
            if rows and abs(cy - rows[-1][0]) < h * 0.08:
                rows[-1][1].append(b)
            else:
                rows.append([cy, [b]])
        for r in rows:
            if len(r[1]) >= 3:
                lp4_rows.append((im, sorted(r[1], key=lambda b: b[0])[:3]))
    for qi, (im, opts) in enumerate(lp4_rows[:5], start=1):
        for letter, b in zip(["a", "b", "c"], opts):
            save_crop(im, snap_to_border(im, b), os.path.join(out_dir, "l-p4", f"q-{qi}-{letter}.jpg"), pad=2)
            exported += 1

    # 3. rw-p1 (word-picture grid on +7) & rw-p3 (word-bank on +11)
    for part_id, offset, fname in [("rw-p1", 7, "words.jpg"), ("rw-p3", 11, "word-bank.jpg")]:
        im, b = largest_box(offset, snap=True)
        if im and b:
            save_crop(im, b, os.path.join(out_dir, part_id, fname), pad=2)
            exported += 1

    # 4. rw-p5 (3 story scenes across +14, +15, +16)
    for si, offset in enumerate([14, 15, 16], start=1):
        im, b = largest_box(offset, snap=True)
        if im and b:
            save_crop(im, b, os.path.join(out_dir, "rw-p5", f"scene-{si}.jpg"), pad=2)
            exported += 1

    doc.close()
    print(f"Done (movers): auto-cropped {exported} images to {out_dir}")


def auto_crop_flyers(pdf_path: str, start_page: int, out_dir: str, zoom: float = 2.0):
    """
    Auto-crops Flyers (18 pages per test: Test 1=5, Test 2=23, Test 3=41)
    from watermark-free native page images.
    """
    doc = pymupdf.open(pdf_path)
    exported = 0

    def largest_box(page_offset: int, min_h: float = 0.14, snap: bool = True):
        p = start_page + page_offset
        if p < 1 or p > len(doc):
            return None, None
        im = render_page(doc, p, zoom)
        boxes = find_boxes(im, min_w=0.35, min_h=min_h, max_w=0.95, max_h=0.88, thresh=215)
        if not boxes:
            return im, None
        b = max(boxes, key=area)
        return im, (snap_to_border(im, b) if snap else b)

    # 1. Single-scene parts: l-p1 (+0), l-p2 (+1), l-p5 (+6), rw-p2 (+8), rw-p3 (+10), rw-p5 (+14)
    for part_id, offset, fname in [
        ("l-p1", 0, "scene.jpg"),
        ("l-p2", 1, "scene.jpg"),
        ("l-p5", 6, "scene.jpg"),
        ("rw-p2", 8, "scene.jpg"),
        ("rw-p3", 10, "word-bank.jpg"),
        ("rw-p5", 14, "scene.jpg"),
    ]:
        im, b = largest_box(offset, min_h=0.12, snap=True)
        if im and b:
            save_crop(im, b, os.path.join(out_dir, part_id, fname), pad=2)
            exported += 1

    # 2. l-p3 (+3): 8 picture option boxes (A..H) in 4 rows x 2 cols
    p_lp3 = start_page + 3
    if p_lp3 <= len(doc):
        im3 = render_page(doc, p_lp3, zoom)
        h3 = im3.size[1]
        b3 = find_boxes(im3, min_w=0.22, min_h=0.10, max_w=0.40, max_h=0.20, thresh=215)
        b3.sort(key=lambda b: (round(((b[1] + b[3]) / 2) / (h3 * 0.15)), b[0]))
        for letter, b in zip("abcdefgh", b3[:8]):
            save_crop(im3, snap_to_border(im3, b), os.path.join(out_dir, "l-p3", f"{letter}.jpg"), pad=2)
            exported += 1

    # 3. l-p4 (+4, +5): 5 questions x 3 options (A, B, C). Page +4 has Ex + Q1 + Q2.
    lp4_rows = []
    for offset, skip_first in [(4, True), (5, False)]:
        p = start_page + offset
        if p > len(doc):
            continue
        im = render_page(doc, p, zoom)
        w, h = im.size
        # Detect individual boxes (~25% wide) AND occasionally merged 2-box pairs (~50% wide)
        raw = find_boxes(im, min_w=0.20, min_h=0.14, max_w=0.58, max_h=0.24, thresh=215)
        split_boxes = []
        for b in raw:
            bw_ratio = (b[2] - b[0]) / w
            if bw_ratio > 0.42:
                # Split merged pair cleanly in half
                mid = (b[0] + b[2]) // 2
                split_boxes.append((b[0], b[1], mid - 2, b[3]))
                split_boxes.append((mid + 2, b[1], b[2], b[3]))
            else:
                split_boxes.append(b)
        split_boxes.sort(key=lambda b: (b[1] + b[3]) / 2)
        rows = []
        for b in split_boxes:
            cy = (b[1] + b[3]) / 2
            if rows and abs(cy - rows[-1][0]) < h * 0.08:
                rows[-1][1].append(b)
            else:
                rows.append([cy, [b]])
        valid_rows = [sorted(r[1], key=lambda b: b[0]) for r in rows if len(r[1]) >= 3]
        if skip_first and len(valid_rows) >= 3:
            valid_rows = valid_rows[1:]
        for row in valid_rows:
            lp4_rows.append((im, row[:3]))

    for qi, (im, opts) in enumerate(lp4_rows[:5], start=1):
        for letter, b in zip(["a", "b", "c"], opts):
            save_crop(im, snap_to_border(im, b), os.path.join(out_dir, "l-p4", f"q-{qi}-{letter}.jpg"), pad=2)
            exported += 1

    # 4. rw-p7 (+17): 3 story pictures
    p_rwp7 = start_page + 17
    if p_rwp7 <= len(doc):
        im7 = render_page(doc, p_rwp7, zoom)
        h7 = im7.size[1]
        b7 = find_boxes(im7, min_w=0.28, min_h=0.18, max_w=0.48, max_h=0.32, thresh=215)
        b7.sort(key=lambda b: (round(((b[1] + b[3]) / 2) / (h7 * 0.20)), b[0]))
        for pi, b in enumerate(b7[:3], start=1):
            save_crop(im7, snap_to_border(im7, b), os.path.join(out_dir, "rw-p7", f"pic-{pi}.jpg"), pad=2)
            exported += 1

    doc.close()
    print(f"Done (flyers): auto-cropped {exported} images to {out_dir}")


def detect_level(pdf_path: str) -> str:
    name = os.path.basename(pdf_path).lower()
    for lvl in ("starters", "movers", "flyers"):
        if lvl in name:
            return lvl
    return "starters"


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", required=True)
    ap.add_argument("--level", choices=["auto", "starters", "movers", "flyers"], default="auto")
    ap.add_argument("--start-page", type=int, required=True, help="1-indexed first page of the test")
    ap.add_argument("--out", required=True)
    ap.add_argument("--zoom", type=float, default=2.0)
    args = ap.parse_args()
    level = detect_level(args.pdf) if args.level == "auto" else args.level
    if level == "movers":
        auto_crop_movers(args.pdf, args.start_page, args.out, args.zoom)
    elif level == "flyers":
        auto_crop_flyers(args.pdf, args.start_page, args.out, args.zoom)
    else:
        auto_crop_starters(args.pdf, args.start_page, args.out, args.zoom)
