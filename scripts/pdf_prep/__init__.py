"""Shared helpers for the NEXIS PDF preparation toolkit (scripts/pdf_prep).

This package never writes into src/, data/ or public/: it only reads source
PDFs/audio and writes everything under the folder passed with --out.
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

__version__ = "1.0.0"

AUDIO_EXTENSIONS = (".mp3", ".m4a", ".wav", ".ogg")
MIN_RENDER_DPI = 180
MIN_TEXT_CHARS = 20
TOP_BAND_RATIO = 0.2
SPREAD_RATIO = 1.2
OCR_MIN_HEADER_CHARS = 8

ROLE_HELP = (
    "role: 'image' = xuất ảnh JPG và đưa vào exam.pdf | "
    "'text' = chỉ đưa vào exam.pdf/text.txt (không xuất ảnh) | "
    "'ignore' = bỏ qua hoàn toàn."
)
AUDIO_HELP = (
    "audio.action: 'copy' = chép 1 tệp nguồn | "
    "'merge' = nối nhiều tệp bằng ffmpeg (không có ffmpeg sẽ chép listening-part-01...) | "
    "'none' = không có audio."
)


def _emit(line: str) -> None:
    """Print one line, falling back to ASCII when a legacy console cannot encode it."""
    try:
        print(line, flush=True)
    except UnicodeEncodeError:
        print(line.encode("ascii", "replace").decode("ascii"), flush=True)


def log(message: str) -> None:
    """Print a progress line."""
    _emit(f"[pdf-prep] {message}")


def warn(message: str) -> None:
    """Print a non-fatal warning line."""
    _emit(f"[pdf-prep] WARNING: {message}")


def read_json(path: str | Path) -> Any:
    with Path(path).open("r", encoding="utf-8") as handle:
        return json.load(handle)


def write_json(path: str | Path, data: Any) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", encoding="utf-8") as handle:
        json.dump(data, handle, ensure_ascii=False, indent=2)
        handle.write("\n")


def write_text(path: str | Path, content: str) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", encoding="utf-8") as handle:
        handle.write(content)


def as_posix(value: str | Path) -> str:
    """Normalise a path for plan/manifest files (forward slashes everywhere)."""
    return Path(value).as_posix()


def relative_posix(path: str | Path, root: str | Path) -> str:
    """Posix path relative to root when possible, otherwise the full path."""
    try:
        return as_posix(Path(path).relative_to(Path(root)))
    except ValueError:
        return as_posix(path)


def iso_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def natural_key(value: str) -> list[Any]:
    """Sort key so that 'part2' comes before 'part10'."""
    parts = re.split(r"(\d+)", value.lower())
    return [int(part) if part.isdigit() else part for part in parts]


def page_image_names(page_no: int, split: bool) -> list[str]:
    """R2 image filenames for one source page (split spreads get -a/-b)."""
    base = f"page-{page_no:02d}"
    return [f"{base}-a.jpg", f"{base}-b.jpg"] if split else [f"{base}.jpg"]


def resolve_path(value: str | Path, base_file: str | Path | None = None) -> Path:
    """Resolve a path from the plan against CWD, then the plan file's ancestors."""
    raw = str(value).strip()
    if not raw:
        return Path(raw)
    candidate = Path(raw).expanduser()
    if candidate.is_absolute() or candidate.exists():
        return candidate
    if base_file is not None:
        anchor = Path(base_file).resolve()
        for parent in [anchor.parent, *anchor.parents][:4]:
            probe = parent / candidate
            if probe.exists():
                return probe
    return candidate


def require_fitz() -> Any:
    """Import PyMuPDF (new module name first) or exit with a clear message."""
    try:
        import pymupdf as fitz  # type: ignore

        return fitz
    except ImportError:
        pass
    try:
        import fitz  # type: ignore

        return fitz
    except ImportError as error:  # pragma: no cover - environment guard
        raise SystemExit(
            "PyMuPDF is not installed. Run: pip install -r scripts/requirements-pdf.txt"
        ) from error


def render_page_pil(page: Any, dpi: int = 72, clip: Any = None) -> Any:
    """Render a PDF page (or a clip rect) into an RGB Pillow image."""
    from PIL import Image

    fitz = require_fitz()
    pixmap = page.get_pixmap(dpi=dpi, clip=clip, colorspace=fitz.csRGB, alpha=False)
    return Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)


class OcrEngine:
    """Optional RapidOCR wrapper: silently becomes a no-op when unavailable."""

    def __init__(self) -> None:
        self._engine: Any = None
        self._ready = False

    @property
    def available(self) -> bool:
        return self._load() is not None

    def _load(self) -> Any:
        if not self._ready:
            self._ready = True
            try:
                from rapidocr_onnxruntime import RapidOCR  # type: ignore

                self._engine = RapidOCR()
            except Exception:
                self._engine = None
        return self._engine

    def read(self, image: Any) -> str:
        engine = self._load()
        if engine is None or image is None:
            return ""
        try:
            import numpy as np  # type: ignore

            # RapidOCR expects BGR; Pillow images are RGB.
            payload = np.ascontiguousarray(np.array(image.convert("RGB"))[:, :, ::-1])
            result, _elapsed = engine(payload)
        except Exception:
            return ""
        if not result:
            return ""
        return " ".join(str(item[1]) for item in result if len(item) > 1)
