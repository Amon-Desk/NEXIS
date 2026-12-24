"""Audio discovery, natural sorting, test matching and safe copy/merge helpers.

Source audio is never modified: every operation only reads a source file and
writes a brand-new copy (or an ffmpeg merge) inside the R2 output folder.
"""
from __future__ import annotations

import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

from . import AUDIO_EXTENSIONS, as_posix, natural_key, resolve_path, warn

TEST_PATTERNS = (
    re.compile(r"test[\s_-]*(\d{1,2})", re.I),
    re.compile(r"(?:^|[^a-z])t[\s_-]*(\d{1,2})(?:[^0-9]|$)", re.I),
    re.compile(r"cd[\s_-]*(\d{1,2})", re.I),
)
PART_HINT = re.compile(r"part|track|cd[\s_-]*\d", re.I)
CODEC_BY_EXT = {
    ".mp3": ["-c:a", "libmp3lame", "-b:a", "192k"],
    ".m4a": ["-c:a", "aac", "-b:a", "192k"],
    ".wav": ["-c:a", "pcm_s16le"],
    ".ogg": ["-c:a", "libvorbis", "-q:a", "5"],
}


def discover(audio_dir: Path) -> list[Path]:
    """Find supported audio files under a folder, natural-sorted."""
    root = Path(audio_dir)
    found = [
        path
        for path in root.rglob("*")
        if path.is_file() and path.suffix.lower() in AUDIO_EXTENSIONS
    ]
    return sorted(found, key=lambda path: natural_key(as_posix(path.relative_to(root))))


def detect_test_number(name: str) -> int | None:
    """Extract a test number from a file/folder name ('Test 1', 'T1', 'CD1')."""
    for pattern in TEST_PATTERNS:
        match = pattern.search(name)
        if match:
            return int(match.group(1))
    return None


def scan_audio(audio_dir: Path) -> list[tuple[int | None, list[Path]]]:
    """Group audio files by detected test number, with a safe fallback."""
    files = discover(audio_dir)
    numbered: dict[int, list[Path]] = {}
    loose: list[Path] = []
    for path in files:
        number = detect_test_number(path.stem)
        if number is None:
            number = detect_test_number(path.parent.name)
        if number is None:
            loose.append(path)
        else:
            numbered.setdefault(number, []).append(path)
    groups: list[tuple[int | None, list[Path]]] = [
        (number, numbered[number]) for number in sorted(numbered)
    ]
    if loose:
        groups.extend(_fallback_groups(loose, max(numbered, default=0) + 1))
    return groups


def _fallback_groups(files: list[Path], start: int) -> list[tuple[int | None, list[Path]]]:
    """Fallback when filenames carry no test number: folders = tests, else per file."""
    folders: dict[str, list[Path]] = {}
    for path in files:
        folders.setdefault(as_posix(path.parent), []).append(path)
    keys = sorted(folders, key=natural_key)
    looks_like_parts = any(PART_HINT.search(path.stem) for path in files)
    if len(keys) > 1 or looks_like_parts:
        warn("no test number in audio filenames; grouping by folder - review plan.json.")
        return [(start + offset, folders[key]) for offset, key in enumerate(keys)]
    warn("no test number in audio filenames; one test per file - review plan.json.")
    return [(start + offset, [path]) for offset, path in enumerate(folders[keys[0]])]


def make_audio_block(files: list[Path]) -> dict[str, Any]:
    """Plan block describing how the audio of one exam should be exported."""
    suffix = files[0].suffix.lower()
    if any(path.suffix.lower() != suffix for path in files):
        warn(f"mixed audio extensions; target filename uses {suffix}.")
    return {
        "sources": [as_posix(path) for path in files],
        "target_filename": f"listening{suffix}",
        "action": "copy" if len(files) == 1 else "merge",
    }


def export(audio: dict[str, Any], target_dir: Path, base_file: Path | None = None) -> list[Path]:
    """Copy or merge the planned audio into target_dir (sources stay untouched)."""
    action = str(audio.get("action") or "none").strip().lower()
    raw_sources = [value for value in audio.get("sources") or [] if str(value).strip()]
    if action == "none" or not raw_sources:
        return []
    sources = [resolve_path(value, base_file) for value in raw_sources]
    missing = [as_posix(path) for path in sources if not path.is_file()]
    if missing:
        raise FileNotFoundError("missing audio source(s): " + ", ".join(missing))
    target_name = str(audio.get("target_filename") or "").strip()
    if not target_name:
        target_name = f"listening{sources[0].suffix.lower()}"
    target = Path(target_dir) / target_name
    target.parent.mkdir(parents=True, exist_ok=True)
    if len(sources) == 1:
        shutil.copy2(sources[0], target)
        return [target]
    if action == "merge":
        if not ffmpeg_available():
            warn("ffmpeg not found in PATH; copying part files instead of merging.")
        elif merge_audio(sources, target):
            return [target]
        else:
            warn("ffmpeg merge failed; copying part files instead.")
    return _copy_parts(sources, Path(target_dir), target_name)


def _copy_parts(sources: list[Path], target_dir: Path, target_name: str) -> list[Path]:
    stem = Path(target_name).stem or "listening"
    suffix = Path(target_name).suffix or sources[0].suffix
    outputs: list[Path] = []
    for offset, source in enumerate(sources):
        part = target_dir / f"{stem}-part-{offset + 1:02d}{suffix}"
        shutil.copy2(source, part)
        outputs.append(part)
    return outputs


def ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None


def merge_audio(sources: list[Path], target: Path) -> bool:
    """Concatenate audio files with ffmpeg's concat filter (optional feature)."""
    command = ["ffmpeg", "-y", "-nostdin", "-hide_banner", "-loglevel", "error"]
    for source in sources:
        command.extend(["-i", str(source)])
    filter_graph = "".join(f"[{index}:a]" for index in range(len(sources)))
    filter_graph += f"concat=n={len(sources)}:v=0:a=1[out]"
    codec = CODEC_BY_EXT.get(Path(target).suffix.lower(), ["-c:a", "aac", "-b:a", "192k"])
    command.extend(["-filter_complex", filter_graph, "-map", "[out]", *codec, str(target)])
    try:
        result = subprocess.run(
            command,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )
    except OSError as error:
        warn(f"could not run ffmpeg: {error}")
        return False
    if result.returncode != 0:
        warn("ffmpeg said: " + (result.stderr or "").strip()[:300])
        if Path(target).exists():
            Path(target).unlink()
        return False
    return Path(target).is_file()
