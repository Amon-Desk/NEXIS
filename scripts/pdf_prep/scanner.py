"""Page classification, header detection and contact sheets (read-only on sources)."""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from . import (
    MIN_TEXT_CHARS, OCR_MIN_HEADER_CHARS, SPREAD_RATIO, TOP_BAND_RATIO, OcrEngine,
    page_image_names, render_page_pil, require_fitz, warn,
)
from . import audio as audio_lib

fitz = require_fitz()

SHEET_PAGE_LIMIT = 40
SHEET_COLUMNS = 5
SHEET_CELL = (310, 440)
LABEL_FONT_SIZE = 40

IGNORE_RULES: list[tuple[str, re.Pattern[str]]] = [
    ("copyright", re.compile(r"©|all rights reserved|first published|\bcopyright\b", re.I)),
    ("contents", re.compile(r"\bcontents\b", re.I)),
    ("introduction", re.compile(r"\bintroduction\b", re.I)),
    ("blank page", re.compile(r"\bblank\s+page\b", re.I)),
    ("speaking", re.compile(r"\bspeaking\b", re.I)),
    ("scene picture", re.compile(r"\bscene\s+picture\b", re.I)),
    ("object cards", re.compile(r"\bobject\s+cards\b", re.I)),
    ("vocabulary list", re.compile(r"\bvocabulary\b", re.I)),
]
TEST_RE = re.compile(r"\btest\s*(\d{1,2})\b", re.I)
PART_RE = re.compile(r"\bpart\s*(\d{1,2})\b", re.I)
LISTENING_RE = re.compile(r"\blistening\b", re.I)
READING_RE = re.compile(r"\breading\s*(?:and|&)\s*writing\b", re.I)


def _flat(text: str) -> str:
    return " ".join(text.split())


def _parse_header(text: str) -> dict[str, Any]:
    """Detect Test N, Part N and the section from a header string."""
    test = TEST_RE.search(text)
    part = PART_RE.search(text)
    section = "listening" if LISTENING_RE.search(text) else None
    if section is None and READING_RE.search(text):
        section = "reading-writing"
    return {
        "test": int(test.group(1)) if test else None,
        "part": int(part.group(1)) if part else None,
        "section": section,
    }


def _inspect(page: Any, ocr: OcrEngine | None) -> dict[str, Any]:
    """Read one page: kind, spread flag, header text, parsed header, ignore reason."""
    rect = page.rect
    text = _flat(page.get_text("text"))
    kind = "native_text" if len(text) >= MIN_TEXT_CHARS else "scanned"
    if kind == "scanned":
        try:
            has_graphics = bool(page.get_images(full=True) or page.get_drawings())
        except Exception:
            has_graphics = True
        kind = "scanned" if has_graphics else "blank"
    clip = fitz.Rect(rect.x0, rect.y0, rect.x1, rect.y0 + rect.height * TOP_BAND_RATIO)
    header = _flat(page.get_text("text", clip=clip))
    if len(header) < OCR_MIN_HEADER_CHARS and kind == "scanned" and ocr is not None:
        header = _flat(f"{header} {ocr.read(render_page_pil(page, dpi=200, clip=clip))}")
    parsed = _parse_header(header or text[:300])
    reason = ""
    for label, pattern in IGNORE_RULES:
        if pattern.search(f"{header} {text[:300]}"):
            reason = label
            break
    return {
        "kind": kind, "split": rect.width > rect.height * SPREAD_RATIO, "header": header[:120],
        "test": parsed["test"], "part": parsed["part"], "section": parsed["section"],
        "reason": reason,
    }


def scan_pages(pdf_path: Path, ocr: OcrEngine | None = None) -> list[dict[str, Any]]:
    """Classify every page of the exam PDF into a reviewable plan record."""
    doc = fitz.open(str(pdf_path))
    records: list[dict[str, Any]] = []
    last: dict[str, Any] = {"test": None, "part": None, "section": None}
    try:
        for index, page in enumerate(doc):
            info = _inspect(page, ocr)
            if info["test"] is not None and info["test"] != last["test"]:
                last["part"] = last["section"] = None
            test = info["test"] if info["test"] is not None else last["test"]
            part = info["part"] if info["part"] is not None else last["part"]
            section = info["section"] or last["section"]
            last.update(test=test, part=part, section=section)

            role, reason = "image", info["reason"]
            if info["kind"] == "blank":
                role, reason = "ignore", reason or "blank page"
            elif reason:
                role = "ignore"
            elif test is None:
                role, reason = "ignore", "no test detected"

            records.append({
                "page": index + 1, "kind": info["kind"], "split": info["split"],
                "test": test, "section": section, "part": part, "role": role,
                "reason": reason, "header": info["header"],
                "image_files": page_image_names(index + 1, info["split"]),
            })
    finally:
        doc.close()
    return records


def scan_keys(keys_path: Path, ocr: OcrEngine | None = None) -> list[dict[str, Any]]:
    """Inspect the answer-key PDF; Speaking/Vocabulary pages are excluded."""
    doc = fitz.open(str(keys_path))
    records: list[dict[str, Any]] = []
    last_test: int | None = None
    try:
        for index, page in enumerate(doc):
            info = _inspect(page, ocr)
            test = info["test"] if info["test"] is not None else last_test
            last_test = test
            reason = info["reason"] or ("blank page" if info["kind"] == "blank" else "")
            records.append({
                "page": index + 1, "kind": info["kind"], "split": info["split"],
                "test": test, "excluded": bool(reason) or info["kind"] == "blank",
                "reason": reason, "header": info["header"],
            })
    finally:
        doc.close()
    return records


def _make_exam(exam_id: str, level: str, test: int | None, page_numbers: list[int]) -> dict[str, Any]:
    title = f"{level.title()} - Test {test}" if test is not None else level.title()
    return {
        "exam_id": exam_id, "title": title, "test": test, "pages": page_numbers,
        "keys_pages": [], "audio": {"sources": [], "target_filename": None, "action": "none"},
    }


def build_exams(pages: list[dict[str, Any]], level: str, prefix: str, start_num: int) -> list[dict[str, Any]]:
    """One exam per detected test number; fallback = one exam with every page."""
    tests = sorted({page["test"] for page in pages if page["test"] is not None})
    if not tests:
        warn("no 'Test N' header detected; putting every page into a single exam.")
        return [_make_exam(f"{prefix}-{start_num:02d}", level, None, [p["page"] for p in pages])]
    return [
        _make_exam(f"{prefix}-{start_num + offset:02d}", level, test,
                   [page["page"] for page in pages if page["test"] == test])
        for offset, test in enumerate(tests)
    ]


def attach_keys(exams: list[dict[str, Any]], keys_records: list[dict[str, Any]]) -> None:
    """Map non-excluded key pages to exams; warn about orphans."""
    by_test = {exam["test"]: exam for exam in exams if exam["test"] is not None}
    orphans: list[int] = []
    for record in keys_records:
        if record["excluded"]:
            continue
        exam = by_test.get(record["test"])
        if exam is None and len(exams) == 1:
            exam = exams[0]
        if exam is None:
            orphans.append(record["page"])
            continue
        exam["keys_pages"].append(record["page"])
    if orphans:
        warn(f"keys pages without a matching exam: {orphans}")


def attach_audio(exams: list[dict[str, Any]], audio_dir: Path) -> None:
    """Attach one audio plan block per exam from the files found in audio_dir."""
    groups = audio_lib.scan_audio(audio_dir)
    if not groups:
        warn(f"no audio files found in {audio_dir}")
        return
    by_test = {exam["test"]: exam for exam in exams if exam["test"] is not None}
    pending = [exam for exam in exams if exam["audio"]["action"] == "none"]
    for test_no, files in groups:
        exam = by_test.get(test_no) if test_no is not None else None
        if exam is None and pending:
            exam = pending[0]
            warn(f"audio group {test_no!r} matched sequentially to {exam['exam_id']}")
        if exam is None:
            warn(f"unused audio files: {[path.name for path in files]}")
            continue
        exam["audio"] = audio_lib.make_audio_block(files)
        pending = [item for item in pending if item is not exam]


def _load_font(size: int) -> Any:
    """Load a bold system font so page numbers stay readable on the sheet."""
    from PIL import ImageFont

    for name in ("arialbd.ttf", "arial.ttf", "DejaVuSans-Bold.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except Exception:
            continue
    return ImageFont.load_default()


def write_contact_sheets(pdf_path: Path, out_dir: Path, limit: int = SHEET_PAGE_LIMIT) -> list[Path]:
    """Render numbered thumbnails (max `limit` pages per sheet) into out_dir."""
    from PIL import Image, ImageDraw

    doc = fitz.open(str(pdf_path))
    outputs: list[Path] = []
    font = _load_font(LABEL_FONT_SIZE)
    try:
        total = doc.page_count
        cell_w, cell_h = SHEET_CELL
        for start in range(0, total, limit):
            chunk = range(start, min(start + limit, total))
            rows = (len(chunk) + SHEET_COLUMNS - 1) // SHEET_COLUMNS
            sheet = Image.new("RGB", (SHEET_COLUMNS * cell_w, rows * cell_h), (255, 255, 255))
            draw = ImageDraw.Draw(sheet)
            for slot, index in enumerate(chunk):
                left, top = (slot % SHEET_COLUMNS) * cell_w, (slot // SHEET_COLUMNS) * cell_h
                thumb = render_page_pil(doc[index], dpi=60)
                thumb.thumbnail((cell_w - 16, cell_h - 16))
                sheet.paste(thumb, (left + (cell_w - thumb.width) // 2, top + (cell_h - thumb.height) // 2))
                draw.rectangle([left + 3, top + 3, left + cell_w - 4, top + cell_h - 4], outline=(120, 120, 120))
                label = str(index + 1)
                bbox = draw.textbbox((0, 0), label, font=font)
                draw.rectangle([left + 8, top + 8, left + bbox[2] + 28, top + bbox[3] + 20], fill=(0, 0, 0))
                draw.text((left + 18 - bbox[0], top + 14 - bbox[1]), label, font=font, fill=(255, 255, 0))
            suffix = "" if total <= limit else f"-{start // limit + 1:02d}"
            target = Path(out_dir) / f"contact-sheet{suffix}.jpg"
            target.parent.mkdir(parents=True, exist_ok=True)
            sheet.save(target, "JPEG", quality=78, optimize=True)
            outputs.append(target)
    finally:
        doc.close()
    return outputs

