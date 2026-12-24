"""Coordinate-grid overlays for AI-assisted cropping.

Everything written here lives under the local-only `_ai_grid/` folder, which is
a sibling of `r2/` and is never referenced by the R2 upload manifest.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

GRID_DIR = "_ai_grid"
GRID_SUFFIX = ".grid.jpg"
GRID_JPEG_QUALITY = 88
MINOR_STEP = 5
MAJOR_STEP = 10
GRID_RGB = (26, 94, 196)
BOX_RGB = (214, 30, 62)
CHIP_LIGHT = (255, 255, 255, 205)
CHIP_TEXT = (18, 36, 84, 255)


def _load_font(size: int) -> Any:
    from PIL import ImageFont

    for name in ("arialbd.ttf", "arial.ttf", "DejaVuSans-Bold.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except Exception:
            continue
    return ImageFont.load_default()


def _chip_metrics(draw: Any, text: str, font: Any, pad: int) -> tuple[int, int, int, int]:
    """(left, top, box_w, box_h) of one label chip, without drawing it."""
    left, top, right, bottom = draw.textbbox((0, 0), text, font=font)
    return left, top, right - left + pad * 2, bottom - top + pad * 2


def _chip(
    draw: Any, origin: tuple[int, int], text: str, font: Any,
    background: tuple[int, int, int, int], foreground: tuple[int, int, int, int],
    pad: int, bounds: tuple[int, int],
) -> tuple[int, int, int, int]:
    """Rounded label chip kept inside the image; returns its pixel box."""
    left, top, box_w, box_h = _chip_metrics(draw, text, font, pad)
    x = min(max(0, origin[0]), max(0, bounds[0] - box_w))
    y = min(max(0, origin[1]), max(0, bounds[1] - box_h))
    box = (x, y, x + box_w, y + box_h)
    draw.rounded_rectangle(box, radius=max(2, pad), fill=background)
    draw.text((x + pad - left, y + pad - top), text, font=font, fill=foreground)
    return box


def _overlaps(first: tuple[int, int, int, int], second: tuple[int, int, int, int]) -> bool:
    return first[0] < second[2] and second[0] < first[2] and first[1] < second[3] and second[1] < first[3]


def _free_origin(
    draw: Any, origin: tuple[int, int], text: str, font: Any, pad: int,
    bounds: tuple[int, int], taken: list[tuple[int, int, int, int]],
) -> tuple[int, int]:
    """Nudge a box label downwards until it clears the labels placed before it."""
    _left, _top, box_w, box_h = _chip_metrics(draw, text, font, pad)
    x = min(max(0, origin[0]), max(0, bounds[0] - box_w))
    y = origin[1]
    for _ in range(8):
        y = min(max(0, y), max(0, bounds[1] - box_h))
        if not any(_overlaps((x, y, x + box_w, y + box_h), other) for other in taken):
            break
        y += box_h + pad // 2
    return x, y


def _dashed_line(
    draw: Any, start: tuple[int, int], end: tuple[int, int],
    fill: tuple[int, int, int, int], width: int, dash: int, gap: int,
) -> None:
    horizontal = abs(end[0] - start[0]) >= abs(end[1] - start[1])
    origin = start[0] if horizontal else start[1]
    span = abs((end[0] - start[0]) if horizontal else (end[1] - start[1]))
    position = 0.0
    while position < span:
        segment = min(position + dash, span)
        if horizontal:
            pair = [(origin + position, start[1]), (origin + segment, start[1])]
        else:
            pair = [(start[0], origin + position), (start[0], origin + segment)]
        draw.line(pair, fill=fill, width=width)
        position += dash + gap


def _dashed_rect(
    draw: Any, box: tuple[int, int, int, int],
    fill: tuple[int, int, int, int], width: int, dash: int, gap: int,
) -> None:
    x0, y0, x1, y1 = box
    for start, end in (
        ((x0, y0), (x1, y0)), ((x0, y1), (x1, y1)),
        ((x0, y0), (x0, y1)), ((x1, y0), (x1, y1)),
    ):
        _dashed_line(draw, start, end, fill, width, dash, gap)


def _draw_grid(draw: Any, width: int, height: int, unit: int) -> None:
    for value in range(MINOR_STEP, 100, MINOR_STEP):
        major = value % MAJOR_STEP == 0
        alpha = 145 if major else 70
        line = unit * 2 if major else unit
        x, y = round(width * value / 100), round(height * value / 100)
        draw.line([(x, 0), (x, height)], fill=(*GRID_RGB, alpha), width=line)
        draw.line([(0, y), (width, y)], fill=(*GRID_RGB, alpha), width=line)


def _draw_axes(draw: Any, width: int, height: int, font: Any, pad: int, unit: int) -> None:
    """Ticks on all four edges plus 0..100 labels; corner labels stay off the rows."""
    bounds = (width, height)
    sample = draw.textbbox((0, 0), "100", font=font)
    chip_w, chip_h = sample[2] - sample[0] + pad * 2, sample[3] - sample[1] + pad * 2
    short, long = max(4, unit * 5), max(8, unit * 10)
    for value in range(0, 101, MINOR_STEP):
        x, y = round(width * value / 100), round(height * value / 100)
        size = long if value % MAJOR_STEP == 0 else short
        color = (*GRID_RGB, 215)
        for pair in (
            [(x, 0), (x, size)], [(x, height - size), (x, height)],
            [(0, y), (size, y)], [(width - size, y), (width, y)],
        ):
            draw.line(pair, fill=color, width=unit)
    top_row, bottom_row = pad, height - chip_h - pad
    for value in range(0, 101, MAJOR_STEP):
        text = str(value)
        cx, cy = round(width * value / 100), round(height * value / 100)
        x = min(max(cx - chip_w // 2, 0), max(0, width - chip_w))
        _chip(draw, (x, top_row), text, font, CHIP_LIGHT, CHIP_TEXT, pad, bounds)
        _chip(draw, (x, bottom_row), text, font, CHIP_LIGHT, CHIP_TEXT, pad, bounds)
        # Side labels sit on the vertical axes; 0/100 move one row inwards so the
        # corners never read as part of the horizontal axis rows.
        if value == 0:
            y = top_row + chip_h + pad // 2
        elif value == 100:
            y = bottom_row - chip_h - pad // 2
        else:
            y = min(max(cy - chip_h // 2, 0), max(0, height - chip_h))
        for origin in ((pad, y), (width - pad - chip_w, y)):
            _chip(draw, origin, text, font, CHIP_LIGHT, CHIP_TEXT, pad, bounds)


def _draw_box(
    draw: Any, box: dict[str, Any], width: int, height: int, font: Any,
    pad: int, unit: int, taken: list[tuple[int, int, int, int]],
) -> None:
    x = float(box.get("x") or 0.0)
    y = float(box.get("y") or 0.0)
    x0, y0 = round(width * x / 100), round(height * y / 100)
    x1 = round(width * (x + float(box.get("w") or 0.0)) / 100)
    y1 = round(height * (y + float(box.get("h") or 0.0)) / 100)
    x1, y1 = max(x1, x0 + 1), max(y1, y0 + 1)
    color = (*BOX_RGB, 235)
    _dashed_rect(
        draw, (x0, y0, x1, y1), color,
        max(2, unit * 2), max(8, unit * 12), max(5, unit * 7),
    )
    label = str(box.get("id") or "box")
    origin = _free_origin(draw, (x0 + pad, y0 + pad), label, font, pad, (width, height), taken)
    taken.append(_chip(
        draw, origin, label, font, color, (255, 255, 255, 255), pad, (width, height),
    ))


def render_grid(image: Any, boxes: list[dict[str, Any]]) -> Any:
    """Copy of `image` with a 5%/10% coordinate grid and labeled box outlines."""
    from PIL import Image, ImageDraw

    base = image.convert("RGB")
    width, height = base.size
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    unit = max(1, round(min(width, height) / 1300))
    pad = max(3, unit * 2)
    tick_font = _load_font(max(11, min(26, round(min(width, height) / 62))))
    box_font = _load_font(max(13, min(30, round(min(width, height) / 50))))

    _draw_grid(draw, width, height, unit)
    _draw_axes(draw, width, height, tick_font, pad, unit)
    taken: list[tuple[int, int, int, int]] = []
    for box in boxes:
        _draw_box(draw, box, width, height, box_font, pad, unit, taken)
    return Image.alpha_composite(base.convert("RGBA"), overlay).convert("RGB")


def grid_path(root: str | Path, level: str, exam_id: str, image_name: str) -> Path:
    """Local-only overlay path for one exported image (outside r2/, never uploaded)."""
    stem = Path(image_name).stem
    return Path(root) / GRID_DIR / level / exam_id / f"{stem}{GRID_SUFFIX}"


def write_grid(image: Any, target: str | Path, boxes: list[dict[str, Any]]) -> Path:
    """Write the grid overlay of `image` (same pixel size) as a JPEG."""
    path = Path(target)
    path.parent.mkdir(parents=True, exist_ok=True)
    render_grid(image, boxes).save(path, "JPEG", quality=GRID_JPEG_QUALITY, optimize=True)
    return path
