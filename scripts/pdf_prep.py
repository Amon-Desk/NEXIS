#!/usr/bin/env python3
"""NEXIS PDF preparation CLI: scan exam PDFs into plan.json, then export media.

Examples (run from the repository root):
    python scripts/pdf_prep.py scan --level movers --pdf "in/movers-exam.pdf" --keys "in/movers-keys.pdf" --audio-dir "in/movers-audio"
    python scripts/pdf_prep.py run --plan work/movers/plan.json

Only the output folder is ever written: the source PDFs/audio and the app
folders (src/, data/, public/) are read-only for this tool. Media goes to
<out>/r2/ (uploaded), review packs to <out>/ai-pack/ and coordinate-grid
overlays to <out>/_ai_grid/ (both local-only).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))

from pdf_prep import (  # noqa: E402
    AUDIO_HELP, ROLE_HELP, OcrEngine, as_posix, iso_now, log, read_json, resolve_path, warn,
    write_json,
)
from pdf_prep import exporter, scanner  # noqa: E402

DEFAULT_LEVEL = "movers"
DEFAULT_DPI = 200
DEFAULT_QUALITY = 82
LEVEL_PREFIX = {"starters": "st", "movers": "mv", "flyers": "fl"}
PLAN_HELP = {
    "pages[].role": ROLE_HELP,
    "pages[].split": "true = trang gốc là 2 trang ghép (spread) -> tách thành page-NN-a.jpg và page-NN-b.jpg.",
    "pages[].image_files": "Chỉ để tham khảo: khi chạy, tên ảnh được tính lại từ 'split'.",
    "exams[].pages": "Số trang của bài thi; muốn chuyển trang sang bài khác thì sửa danh sách này.",
    "exams[].keys_pages": "Số trang đáp án (trong keys_pdf) thuộc bài thi này.",
    "exams[].audio": AUDIO_HELP,
}
EPILOG = """steps:
  1. scan  -> writes <out>/plan.json and numbered <out>/contact-sheets/contact-sheet.jpg
  2. review plan.json with the contact sheet: set pages[].role to image|text|ignore,
     flip pages[].split for two-page spreads, fix exams[].pages / keys_pages / audio
  3. run   -> writes <out>/r2/<level>/<exam-id>/ media and <out>/ai-pack/<exam-id>/
             (exam.pdf, keys.pdf, text.txt, media-manifest.json)
             plus local-only grid copies in <out>/_ai_grid/<level>/<exam-id>/

manifest pages carry exact geometry for AI exam generation:
  width / height   -> pixel size of the exported JPG (rendered at >= 180 DPI)
  detectedBoxes    -> embedded illustrations as {id: box_1.., x, y, w, h} in % (0-100)
  grid             -> matching <out>/_ai_grid/... overlay (5%/10% grid + box outlines)
_ai_grid/ is never uploaded: only the files under <out>/r2/ go to the bucket.
"""


def _resolve_inputs(args: argparse.Namespace) -> tuple[Path, Path | None, Path | None]:
    pdf = resolve_path(args.pdf)
    if not pdf.is_file():
        raise SystemExit(f"exam PDF not found: {args.pdf}")
    keys = resolve_path(args.keys) if args.keys else None
    if keys is not None and not keys.is_file():
        raise SystemExit(f"answer-key PDF not found: {args.keys}")
    audio_dir = resolve_path(args.audio_dir) if args.audio_dir else None
    if audio_dir is not None and not audio_dir.is_dir():
        raise SystemExit(f"audio folder not found: {args.audio_dir}")
    return pdf, keys, audio_dir


def _existing_ids(level: str) -> set[str]:
    """Exam ids already present in data/catalog/<level>.json (read-only sanity check)."""
    catalog = Path(__file__).resolve().parent.parent / "data" / "catalog" / f"{level}.json"
    if not catalog.is_file():
        return set()
    try:
        entries = read_json(catalog)
    except (OSError, ValueError):
        return set()
    return {str(item["id"]) for item in entries or [] if isinstance(item, dict) and item.get("id")}


def cmd_scan(args: argparse.Namespace) -> None:
    """Inspect the PDFs/audio, write the contact sheet and an editable plan.json."""
    pdf, keys, audio_dir = _resolve_inputs(args)
    level = args.level
    prefix = args.prefix or LEVEL_PREFIX[level]
    ocr = OcrEngine()
    if ocr.available:
        log("RapidOCR found: headers of scanned pages will be OCR-ed.")
    else:
        log("RapidOCR not installed: scanned headers stay empty (optional dependency).")

    pages = scanner.scan_pages(pdf, ocr)
    exams = scanner.build_exams(pages, level, prefix, args.start_num)
    clashes = [exam["exam_id"] for exam in exams if exam["exam_id"] in _existing_ids(level)]
    if clashes:
        warn(f"exam id(s) already used in data/catalog/{level}.json: {', '.join(clashes)}")
        warn("use --start-num or --prefix so new media never overwrites existing exams.")
    keys_records = scanner.scan_keys(keys, ocr) if keys is not None else []
    scanner.attach_keys(exams, keys_records)
    if audio_dir is not None:
        scanner.attach_audio(exams, audio_dir)

    out_dir = Path(args.out) if args.out else Path("work") / level
    for sheet in scanner.write_contact_sheets(pdf, out_dir / "contact-sheets"):
        log(f"contact sheet: {as_posix(sheet)}")

    plan = {
        "version": 1,
        "generated_at": iso_now(),
        "level": level,
        "prefix": prefix,
        "start_num": args.start_num,
        "sources": {
            "exam_pdf": as_posix(pdf),
            "keys_pdf": as_posix(keys) if keys is not None else None,
            "audio_dir": as_posix(audio_dir) if audio_dir is not None else None,
        },
        "output": {"dpi": args.dpi, "quality": args.quality},
        "exams": exams,
        "pages": pages,
        "keys_pages": keys_records,
        "_help": PLAN_HELP,
    }
    plan_path = out_dir / "plan.json"
    write_json(plan_path, plan)
    image_pages = sum(1 for page in pages if page["role"] == "image")
    log(f"plan written: {as_posix(plan_path)} ({len(exams)} exam(s), {image_pages} image page(s))")
    log("review the contact sheet + plan.json, then run:")
    log(f'  python scripts/pdf_prep.py run --plan "{as_posix(plan_path)}"')


def cmd_run(args: argparse.Namespace) -> None:
    """Export R2 media and the ai-pack folders from a reviewed plan.json."""
    plan_path = Path(args.plan)
    if not plan_path.is_file():
        raise SystemExit(f"plan not found: {args.plan}")
    plan: dict[str, Any] = read_json(plan_path)
    options = plan.get("output") or {}
    dpi = int(args.dpi or options.get("dpi") or DEFAULT_DPI)
    quality = int(args.quality or options.get("quality") or DEFAULT_QUALITY)
    out_dir = Path(args.out) if args.out else plan_path.parent
    exporter.run_plan(plan, plan_path, out_dir, dpi=dpi, quality=quality)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="pdf_prep.py",
        description="Prepare exam PDFs for NEXIS: scan into plan.json, then export R2 media + ai-pack.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=EPILOG,
    )
    sub = parser.add_subparsers(dest="command", required=True)

    scan_cmd = sub.add_parser("scan", help="inspect PDFs/audio and write an editable plan.json")
    scan_cmd.add_argument("--pdf", required=True, help="exam PDF (source, opened read-only)")
    scan_cmd.add_argument("--keys", help="answer-key PDF (optional)")
    scan_cmd.add_argument("--audio-dir", help="folder with listening audio files (optional)")
    scan_cmd.add_argument("--level", default=DEFAULT_LEVEL, choices=sorted(LEVEL_PREFIX), help="exam level")
    scan_cmd.add_argument("--prefix", help="exam id prefix, e.g. mv (default: derived from --level)")
    scan_cmd.add_argument("--start-num", type=int, default=1, help="first exam number (default: 1)")
    scan_cmd.add_argument("--out", help="output folder (default: work/<level>)")
    scan_cmd.add_argument("--dpi", type=int, default=DEFAULT_DPI, help="render DPI saved into the plan (raised to 180 minimum)")
    scan_cmd.add_argument("--quality", type=int, default=DEFAULT_QUALITY, help="JPEG quality saved into the plan")
    scan_cmd.set_defaults(func=cmd_scan)

    run_cmd = sub.add_parser("run", help="export R2 media + ai-pack from a reviewed plan.json")
    run_cmd.add_argument("--plan", required=True, help="path to plan.json")
    run_cmd.add_argument("--out", help="output folder (default: folder that holds plan.json)")
    run_cmd.add_argument("--dpi", type=int, help="override output.dpi from the plan")
    run_cmd.add_argument("--quality", type=int, help="override output.quality from the plan")
    run_cmd.set_defaults(func=cmd_run)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    args.func(args)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
