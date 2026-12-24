"""Detect embedded illustration boxes on a PDF page as normalized percentages.

The numbers are meant for AI exam generation: instead of guessing crop
coordinates, a caller can reuse `box_1`, `box_2`, ... or read exact pins.
"""
from __future__ import annotations

from typing import Any

from . import require_fitz, warn

fitz = require_fitz()

MIN_SIDE_RATIO = 0.04   # ignore specks smaller than 4% of the page width or height
MAX_SIDE_RATIO = 0.95   # ignore full-page background wrappers (> 95% on both axes)
MERGE_OVERLAP = 0.5     # fragments sharing this much of the smaller box get merged
MERGE_SIZE_RATIO = 4.0  # ...but only when both fragments are comparably sized
ROW_BAND = 0.02         # boxes within 2% of the page height count as one row
MAX_BOXES = 40
BOX_ID = "box_{index}"


def _area(rect: Any) -> float:
    return max(0.0, rect.width) * max(0.0, rect.height)


def _overlap_ratio(first: Any, second: Any) -> float:
    """Share of the smaller box that both boxes have in common."""
    smaller = min(_area(first), _area(second))
    if smaller <= 0:
        return 0.0
    common = first & second
    if common.is_empty:
        return 0.0
    return _area(common) / smaller


def _raw_boxes(page: Any) -> list[Any]:
    """Embedded image boxes of one page, filtered for specks and page wrappers."""
    rect = page.rect
    if rect.width <= 0 or rect.height <= 0:
        return []
    try:
        infos = page.get_image_info(xrefs=True)
    except Exception:
        return []
    boxes: list[Any] = []
    for info in infos or []:
        bbox = info.get("bbox")
        if not bbox or len(bbox) != 4:
            continue
        box = fitz.Rect(bbox) & rect
        if box.is_empty or box.width <= 0 or box.height <= 0:
            continue
        width_ratio, height_ratio = box.width / rect.width, box.height / rect.height
        if width_ratio < MIN_SIDE_RATIO or height_ratio < MIN_SIDE_RATIO:
            continue
        if width_ratio > MAX_SIDE_RATIO and height_ratio > MAX_SIDE_RATIO:
            continue
        boxes.append(box)
    return boxes


def _mergeable(first: Any, second: Any) -> bool:
    """True when two fragments overlap enough and are comparably sized.

    An illustration sitting inside a wide band or banner must stay its own box:
    merging is only for tiles of the same picture, so the two areas have to be
    within a factor of MERGE_SIZE_RATIO of each other.
    """
    areas = sorted((_area(first), _area(second)))
    if areas[0] <= 0 or areas[1] > areas[0] * MERGE_SIZE_RATIO:
        return False
    return _overlap_ratio(first, second) >= MERGE_OVERLAP


def _merge(boxes: list[Any]) -> list[Any]:
    """Union overlapping fragments until no pair overlaps enough to merge."""
    pending = list(boxes)
    merged: list[Any] = []
    while pending:
        current = pending.pop(0)
        index = 0
        while index < len(pending):
            if _mergeable(current, pending[index]):
                current = current | pending.pop(index)
                index = 0
                continue
            index += 1
        merged.append(current)
    return merged


def _keep(rect: Any, box: Any) -> bool:
    """Same speck/wrapper rules, re-applied after fragments were merged."""
    if box.width <= 0 or box.height <= 0:
        return False
    width_ratio, height_ratio = box.width / rect.width, box.height / rect.height
    if width_ratio < MIN_SIDE_RATIO or height_ratio < MIN_SIDE_RATIO:
        return False
    return not (width_ratio > MAX_SIDE_RATIO and height_ratio > MAX_SIDE_RATIO)


def _percent(rect: Any, box: Any) -> dict[str, float]:
    """One box as normalized percentages (0-100), clamped to the page."""
    x = min(100.0, max(0.0, (box.x0 - rect.x0) / rect.width * 100))
    y = min(100.0, max(0.0, (box.y0 - rect.y0) / rect.height * 100))
    width = min(100.0 - x, max(0.0, box.width / rect.width * 100))
    height = min(100.0 - y, max(0.0, box.height / rect.height * 100))
    return {
        "x": round(x, 1),
        "y": round(y, 1),
        "w": round(width, 1),
        "h": round(height, 1),
    }


def detect_boxes(page: Any) -> list[dict[str, Any]]:
    """Normalized illustration boxes in reading order: box_1, box_2, ..."""
    rect = page.rect
    boxes = [box for box in _merge(_raw_boxes(page)) if _keep(rect, box)]
    if not boxes:
        return []
    band = max(rect.height * ROW_BAND, 0.01)
    boxes.sort(key=lambda box: (round(box.y0 / band), box.x0))
    if len(boxes) > MAX_BOXES:
        warn(f"page {page.number + 1}: {len(boxes)} image boxes found, keeping {MAX_BOXES}")
        boxes = boxes[:MAX_BOXES]
    return [
        {"id": BOX_ID.format(index=index), **_percent(rect, box)}
        for index, box in enumerate(boxes, start=1)
    ]


def slice_boxes(boxes: list[dict[str, Any]], part: int, parts: int) -> list[dict[str, Any]]:
    """Clip full-page boxes into one horizontal slice (spread halves) and renumber."""
    if parts <= 1:
        return [dict(box) for box in boxes]
    left = 100.0 * part / parts
    right = 100.0 * (part + 1) / parts
    span = right - left
    sliced: list[tuple[float, float, float, float]] = []
    for box in boxes:
        start = max(left, float(box["x"]))
        end = min(right, float(box["x"]) + float(box["w"]))
        if end - start <= 0.05:
            continue
        sliced.append((float(box["y"]), start - left, end - start, float(box["h"])))
    sliced.sort(key=lambda item: (item[0], item[1]))
    return [
        {
            "id": BOX_ID.format(index=index),
            "x": round(item[1] / span * 100, 1),
            "y": round(item[0], 1),
            "w": round(item[2] / span * 100, 1),
            "h": round(item[3], 1),
        }
        for index, item in enumerate(sliced, start=1)
    ]
