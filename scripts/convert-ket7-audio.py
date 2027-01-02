#!/usr/bin/env python3
"""Concatenates and transcodes the 20 Cambridge KET 7 WMA audio tracks
into 4 browser-compatible MP3 files (one per test) using imageio-ffmpeg.

Track mapping (verified from PDF p.152):
  ket7-01: tracks 01..05
  ket7-02: tracks 06..10
  ket7-03: tracks 11..15
  ket7-04: tracks 16..20

Usage:
  python scripts/convert-ket7-audio.py
"""
from __future__ import annotations

import subprocess
from pathlib import Path
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
AUDIO_SRC = ROOT / "work" / "ket7" / "source" / "audio"
PUBLIC_ROOT = ROOT / "public"

TESTS = [
    ("ket7-01", range(1, 6)),
    ("ket7-02", range(6, 11)),
    ("ket7-03", range(11, 16)),
    ("ket7-04", range(16, 21)),
]


def main() -> None:
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    for exam_id, tracks in TESTS:
        inputs = [AUDIO_SRC / f"{t:02d}.wma" for t in tracks]
        missing = [p.name for p in inputs if not p.is_file() or p.stat().st_size < 100_000]
        if missing:
            raise SystemExit(f"Missing WMA tracks for {exam_id}: {missing}")

        out_dir = PUBLIC_ROOT / "ket" / exam_id / "audio"
        out_dir.mkdir(parents=True, exist_ok=True)
        dest = out_dir / f"{exam_id}.mp3"

        cmd = [ffmpeg, "-y"]
        for p in inputs:
            cmd.extend(["-i", str(p)])
        filter_inputs = "".join(f"[{i}:a]" for i in range(len(inputs)))
        cmd.extend([
            "-filter_complex",
            f"{filter_inputs}concat=n={len(inputs)}:v=0:a=1[outa]",
            "-map", "[outa]",
            "-ac", "1",
            "-ar", "44100",
            "-b:a", "64k",
            "-codec:a", "libmp3lame",
            str(dest),
        ])
        print(f"[audio] Converting {exam_id} ({len(inputs)} tracks) -> {dest.relative_to(ROOT)} ...")
        subprocess.run(cmd, check=True)
        print(f"[audio] Done {exam_id}: {dest.stat().st_size / (1024 * 1024):.2f} MB")


if __name__ == "__main__":
    main()
