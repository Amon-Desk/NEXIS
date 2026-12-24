"""Export R2-ready JPGs/audio, an AI review pack (ai-pack/) and local grid copies.

Sources are only read: pages are rendered into new files and page subsets are
inserted into brand-new PDFs, so the original PDFs are never touched.
The `_ai_grid/` overlays are local-only and live outside the uploaded `r2/` tree.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

from . import (
    MIN_RENDER_DPI,
    as_posix,
    log,
    page_image_names,
    relative_posix,
    render_page_pil,
    require_fitz,
    resolve_path,
    warn,
    write_json,
    write_text,
)
from . import audio as audio_lib
from . import geometry, grid, manifest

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
    if dpi < MIN_RENDER_DPI:
        warn(f"render DPI {dpi} is below {MIN_RENDER_DPI}; using {MIN_RENDER_DPI} so crops stay sharp")
        dpi = MIN_RENDER_DPI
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

    renders = _export_images(
        active, exam_doc, r2_dir, dpi=dpi, quality=quality,
        grid_root=out_dir, level=level, exam_id=exam_id,
    )
    files = [item["file"] for group in renders.values() for item in group]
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
    write_json(manifest_path, manifest.build_manifest(exam, level, pages, exam_id, out_dir, renders))
    files.append(manifest_path)
    files += [item["grid"] for group in renders.values() for item in group if item.get("grid")]
    for path in files:
        size_kb = path.stat().st_size / 1024 if path.is_file() else 0.0
        log(f"{relative_posix(path, out_dir)}  ({size_kb:,.0f} KB)")
    return files


def _export_images(
    pages: list[dict[str, Any]],
    doc: Any,
    r2_dir: Path,
    dpi: int,
    quality: int,
    grid_root: Path,
    level: str,
    exam_id: str,
) -> dict[int, list[dict[str, Any]]]:
    """Render every 'image' page into r2_dir (spreads become -a.jpg and -b.jpg).

    Returns per 1-based PDF page the exported pixel size, the normalized
    illustration boxes and the local-only `_ai_grid/` overlay of every JPG.
    """
    renders: dict[int, list[dict[str, Any]]] = {}
    renderable = [record for record in pages if str(record.get("role")) == "image"]
    if not renderable:
        return renders
    r2_dir.mkdir(parents=True, exist_ok=True)
    for record in renderable:
        number = int(record["page"])
        if not 1 <= number <= doc.page_count:
            warn(f"page {number} is outside the exam PDF; skipped")
            continue
        page = doc[number - 1]
        names = page_image_names(number, bool(record.get("split")))
        image = render_page_pil(page, dpi=dpi)
        parts = _halves(image) if len(names) == 2 else [image]
        page_boxes = geometry.detect_boxes(page)
        group: list[dict[str, Any]] = []
        for index, (name, part) in enumerate(zip(names, parts)):
            target = r2_dir / name
            part.save(target, "JPEG", quality=quality, optimize=True)
            boxes = geometry.slice_boxes(page_boxes, index, len(parts))
            overlay = grid.write_grid(part, grid.grid_path(grid_root, level, exam_id, name), boxes)
            group.append({
                "file": target, "name": name, "width": part.width,
                "height": part.height, "boxes": boxes, "grid": overlay,
            })
        renders[number] = group
    return renders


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
