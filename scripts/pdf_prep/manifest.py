"""Build ai-pack/<exam-id>/media-manifest.json (R2 paths + page geometry)."""
from __future__ import annotations

from pathlib import Path
from typing import Any

from . import AUDIO_EXTENSIONS, iso_now, page_image_names, relative_posix
from . import grid


def render_entry(item: dict[str, Any], folder: str, out_dir: Path) -> dict[str, Any]:
    """Geometry of one exported JPG (bucket path, pixel size, boxes, grid overlay)."""
    return {
        "file": f"{folder}/{item['name']}",
        "width": item["width"],
        "height": item["height"],
        "detectedBoxes": item["boxes"],
        "grid": relative_posix(item["grid"], out_dir) if item.get("grid") else None,
    }


def build_manifest(
    exam: dict[str, Any],
    level: str,
    pages: list[dict[str, Any]],
    exam_id: str,
    out_dir: Path,
    renders: dict[int, list[dict[str, Any]]] | None = None,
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
            page_entry(record, [f"{folder}/{name}" for name in names], folder, out_dir, renders)
            for record, names in listed
        ],
        "keys_pages": exam.get("keys_pages") or [],
        "ai_pack": {
            "exam_pdf": f"{pack}/exam.pdf",
            "keys_pdf": f"{pack}/keys.pdf",
            "text": f"{pack}/text.txt",
            "manifest": f"{pack}/media-manifest.json",
        },
        "ai_grid": {
            "folder": f"{grid.GRID_DIR}/{level}/{exam_id}",
            "local_only": True,
            "note": "coordinate-grid overlays for AI crop planning; never uploaded (only r2/ is).",
        },
    }


def page_entry(
    record: dict[str, Any],
    files: list[str],
    folder: str,
    out_dir: Path,
    renders: dict[int, list[dict[str, Any]]] | None,
) -> dict[str, Any]:
    """One manifest page with exact geometry: pixel size, boxes and grid overlay."""
    entry: dict[str, Any] = {
        "page": record.get("page"),
        "section": record.get("section"),
        "part": record.get("part"),
        "files": files,
    }
    group = (renders or {}).get(int(record.get("page") or 0)) or []
    if not group:
        return entry
    primary = render_entry(group[0], folder, out_dir)
    entry.update({
        "width": primary["width"],
        "height": primary["height"],
        "detectedBoxes": primary["detectedBoxes"],
        "grid": primary["grid"],
    })
    if len(group) > 1:
        # Two-page spread: each half has its own pixel size and box coordinates.
        entry["split"] = True
        entry["renders"] = [render_entry(item, folder, out_dir) for item in group]
    return entry
