"""Export R2-ready JPGs/audio plus an AI review pack (ai-pack/) per exam.

Sources are only read: pages are rendered into new files and page subsets are
inserted into brand-new PDFs, so the original PDFs are never touched.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

from . import (
    AUDIO_EXTENSIONS,
    as_posix,
    iso_now,
    log,
    page_image_names,
    render_page_pil,
    require_fitz,
    resolve_path,
    warn,
    write_json,
    write_text,
)
from . import audio as audio_lib

fitz = require_fitz()


def validate_sources(plan: dict[str, Any], base_file: Path | None) -> tuple[Path, Path | None]:
    """Fail fast when any planned source file is missing, before writing anything."""
    sources = plan.get("sources") or {}
    exam_pdf = resolve_path(sources.get("exam_pdf") or "", base_file)
    keys_raw = sources.get("keys_pdf") or ""
    keys_pdf = resolve_path(keys_raw, base_file) if str(keys_raw).strip() else None
    missing: list[str] = []
    if not exam_pdf.is_file():
        missing.append(as_posix(exam_pdf))
    if keys_pdf is not None and not keys_pdf.is_file():
        missing.append(as_posix(keys_pdf))
    for exam in plan.get("exams") or []:
        for value in (exam.get("audio") or {}).get("sources") or []:
            if not resolve_path(value, base_file).is_file():
                missing.append(as_posix(resolve_path(value, base_file)))
    if missing:
        raise SystemExit("missing source file(s):\n  - " + "\n  - ".join(missing))
    return exam_pdf, keys_pdf


def run_plan(
    plan: dict[str, Any], plan_file: Path, out_dir: Path, dpi: int = 150, quality: int = 82
) -> list[Path]:
    """Export every exam of the plan into out_dir/r2/<level>/ and out_dir/ai-pack/."""
    base_file = Path(plan_file) if plan_file else None
    exam_pdf, keys_pdf = validate_sources(plan, base_file)
    level = str(plan.get("level") or "movers").strip().lower()
    lookup = {int(record["page"]): record for record in plan.get("pages") or []}
    written: list[Path] = []
    exam_doc = fitz.open(str(exam_pdf))
    keys_doc = fitz.open(str(keys_pdf)) if keys_pdf is not None else None
    try:
        for exam in plan.get("exams") or []:
            written += _export_exam(
                exam=exam,
                lookup=lookup,
                docs=(exam_doc, keys_doc),
                level=level,
                out_dir=Path(out_dir),
                dpi=dpi,
                quality=quality,
                base_file=base_file,
            )
    finally:
        exam_doc.close()
        if keys_doc is not None:
            keys_doc.close()
    log(f"exported {len(written)} file(s) into {as_posix(out_dir)}")
    return written


def _export_exam(
    exam: dict[str, Any],
    lookup: dict[int, dict[str, Any]],
    docs: tuple[Any, Any],
    level: str,
    out_dir: Path,
    dpi: int,
    quality: int,
    base_file: Path | None,
) -> list[Path]:
    exam_doc, keys_doc = docs
    exam_id = str(exam["exam_id"]).strip()
    numbers = [int(number) for number in exam.get("pages") or []]
    pages = [lookup[number] for number in numbers if number in lookup]
    if len(pages) != len(numbers):
        warn(f"{exam_id}: {len(numbers) - len(pages)} planned page(s) are missing from plan.pages")
    active = [record for record in pages if str(record.get("role")) != "ignore"]
    r2_dir = out_dir / "r2" / level / exam_id
    pack_dir = out_dir / "ai-pack" / exam_id

    files = _export_images(active, exam_doc, r2_dir, dpi, quality)
    files += audio_lib.export(exam.get("audio") or {}, r2_dir, base_file)

    number_list = [int(record["page"]) for record in active]
    keys_numbers = [int(number) for number in exam.get("keys_pages") or []]
    for target in (
        _write_pdf(exam_doc, number_list, pack_dir / "exam.pdf"),
        _write_pdf(keys_doc, keys_numbers, pack_dir / "keys.pdf"),
    ):
        if target is not None:
            files.append(target)
    files.append(_write_text_pack(exam, active, docs, keys_numbers, pack_dir / "text.txt"))
    manifest_path = pack_dir / "media-manifest.json"
    write_json(manifest_path, _manifest(exam, level, pages, exam_id, out_dir))
    files.append(manifest_path)
    for path in files:
        size_kb = path.stat().st_size / 1024 if path.is_file() else 0.0
        log(f"{_relative(path, out_dir)}  ({size_kb:,.0f} KB)")
    return files


def _relative(path: Path, root: Path) -> str:
    try:
        return as_posix(path.relative_to(root))
    except ValueError:
        return as_posix(path)


def _export_images(pages: list[dict[str, Any]], doc: Any, r2_dir: Path, dpi: int, quality: int) -> list[Path]:
    """Render every 'image' page into r2_dir (spreads become -a.jpg and -b.jpg)."""
    outputs: list[Path] = []
    renderable = [record for record in pages if str(record.get("role")) == "image"]
    if not renderable:
        return outputs
    r2_dir.mkdir(parents=True, exist_ok=True)
    for record in renderable:
        number = int(record["page"])
        if not 1 <= number <= doc.page_count:
            warn(f"page {number} is outside the exam PDF; skipped")
            continue
        names = page_image_names(number, bool(record.get("split")))
        image = render_page_pil(doc[number - 1], dpi=dpi)
        parts = _halves(image) if len(names) == 2 else [image]
        for name, part in zip(names, parts):
            target = r2_dir / name
            part.save(target, "JPEG", quality=quality, optimize=True)
            outputs.append(target)
    return outputs


def _halves(image: Any) -> list[Any]:
    """Left/right halves of a two-page spread, preserving the reading order."""
    width, height = image.size
    middle = width // 2
    return [image.crop((0, 0, middle, height)), image.crop((middle, 0, width, height))]


def _write_pdf(doc: Any, numbers: list[int], target: Path) -> Path | None:
    """Copy the selected 1-based pages into a brand-new PDF (source stays as is)."""
    if doc is None:
        return None
    selected = sorted({n for n in numbers if isinstance(n, int) and 1 <= n <= doc.page_count})
    if not selected:
        return None
    target.parent.mkdir(parents=True, exist_ok=True)
    subset = fitz.open()
    try:
        for number in selected:
            subset.insert_pdf(doc, from_page=number - 1, to_page=number - 1)
        subset.save(str(target))
    finally:
        subset.close()
    return target


def _page_text(doc: Any, number: int) -> str:
    """Flattened embedded text of one 1-based page (empty for scanned pages)."""
    try:
        return " ".join(doc[number - 1].get_text("text").split())
    except Exception:
        return ""


def _write_text_pack(
    exam: dict[str, Any], pages: list[dict[str, Any]], docs: tuple[Any, Any],
    keys_numbers: list[int], target: Path,
) -> Path:
    """Plain-text dump of the exam + key pages so an AI can read it directly."""
    exam_doc, keys_doc = docs
    header = f"{exam.get('exam_id')} | {exam.get('title')}"
    lines = [header, "=" * len(header), ""]
    blocks = (
        ("EXAM", exam_doc, [int(record["page"]) for record in pages]),
        ("ANSWER KEY", keys_doc, keys_numbers),
    )
    for label, doc, numbers in blocks:
        if doc is None or not numbers:
            continue
        lines += [f"--- {label} ---", ""]
        for number in numbers:
            if 1 <= number <= doc.page_count:
                lines += [f"[page {number}]", _page_text(doc, number) or "(no embedded text)", ""]
    write_text(target, "\n".join(lines).rstrip() + "\n")
    return target


def _manifest(
    exam: dict[str, Any], level: str, pages: list[dict[str, Any]], exam_id: str, out_dir: Path
) -> dict[str, Any]:
    """Map every exported file to its R2 path (relative to the bucket root)."""
    folder = f"{level}/{exam_id}"
    pack = f"ai-pack/{exam_id}"
    r2_dir = out_dir / "r2" / level / exam_id
    image_pages = [record for record in pages if str(record.get("role")) == "image"]
    # Filenames are recomputed from 'split' so a manual plan edit can never go stale.
    listed = [(record, page_image_names(int(record["page"]), bool(record.get("split")))) for record in image_pages]
    audio = sorted(
        f"{folder}/{path.name}"
        for path in (r2_dir.glob("*") if r2_dir.is_dir() else [])
        if path.is_file() and path.suffix.lower() in AUDIO_EXTENSIONS
    )
    return {
        "exam_id": exam_id,
        "level": level,
        "title": exam.get("title"),
        "generated_at": iso_now(),
        "r2": {
            "folder": folder,
            "images": [f"{folder}/{name}" for _record, names in listed for name in names],
            "audio": audio,
        },
        "pages": [
            {
                "page": record.get("page"),
                "section": record.get("section"),
                "part": record.get("part"),
                "files": [f"{folder}/{name}" for name in names],
            }
            for record, names in listed
        ],
        "keys_pages": exam.get("keys_pages") or [],
        "ai_pack": {
            "exam_pdf": f"{pack}/exam.pdf",
            "keys_pdf": f"{pack}/keys.pdf",
            "text": f"{pack}/text.txt",
            "manifest": f"{pack}/media-manifest.json",
        },
    }
