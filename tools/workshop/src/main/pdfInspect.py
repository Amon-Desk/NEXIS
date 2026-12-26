#!/usr/bin/env python3
"""Read-only Text-First PDF Inspector & Extractor for NEXIS Workshop.

Inspects a source PDF using PyMuPDF (fitz) without modifying the input file,
prioritizing native extractable PDF text over scanned images:
  1. tier_1_native_text      — Clean native PDF text, no essential visuals
  2. tier_2_ocr_recommended  — Sparse/garbled text, OCR verification needed
  3. tier_3_text_plus_visual — Native text + significant embedded illustration/chart/map
  4. tier_4_scan_fallback    — Scanned image page with negligible native text

Outputs:
  <out>/text.txt                — Verbatim native extracted text with page markers
  <out>/extraction-report.json  — Per-page tier classification & review flags
  <out>/essential-visuals/      — Exported JPGs ONLY for pages needing visuals/fallback
"""
from __future__ import annotations

import argparse
import datetime
import json
from pathlib import Path
import sys

try:
    import fitz  # PyMuPDF
except ImportError as exc:
    sys.stderr.write(f"[pdfInspect] PyMuPDF (pymupdf) is required: {exc}\n")
    sys.exit(2)


def analyze_pdf(pdf_path: Path, out_dir: Path, max_visual_pages: int = 40) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    visuals_dir = out_dir / "essential-visuals"

    doc = fitz.open(str(pdf_path))
    total_pages = len(doc)
    text_blocks: list[str] = []
    page_records: list[dict] = []

    tier1 = 0
    tier2 = 0
    tier3 = 0
    tier4 = 0
    flagged_pages: list[int] = []
    exported_visuals = 0

    for idx in range(total_pages):
        page_num = idx + 1
        page = doc[idx]
        raw_text = (page.get_text("text") or "").strip()
        char_count = len(raw_text)
        word_count = len(raw_text.split()) if raw_text else 0
        images = page.get_images(full=True)
        image_count = len(images)

        # Estimate visual significance
        has_large_image = False
        for img in images:
            w = img[2] if len(img) > 2 else 0
            h = img[3] if len(img) > 3 else 0
            if w >= 280 and h >= 180:
                has_large_image = True
                break

        if char_count >= 120 and not has_large_image:
            tier = "tier_1_native_text"
            tier1 += 1
            needs_visual = False
        elif char_count >= 120 and has_large_image:
            tier = "tier_3_text_plus_visual"
            tier3 += 1
            needs_visual = True
        elif 20 <= char_count < 120:
            tier = "tier_2_ocr_recommended"
            tier2 += 1
            flagged_pages.append(page_num)
            needs_visual = True
        else:
            tier = "tier_4_scan_fallback"
            tier4 += 1
            flagged_pages.append(page_num)
            needs_visual = True

        visual_rel = None
        if needs_visual and exported_visuals < max_visual_pages:
            visuals_dir.mkdir(parents=True, exist_ok=True)
            pix = page.get_pixmap(matrix=fitz.Matrix(1.8, 1.8))
            img_name = f"page-{page_num:03d}.jpg"
            pix.save(str(visuals_dir / img_name))
            visual_rel = f"essential-visuals/{img_name}"
            exported_visuals += 1

        text_blocks.append(
            f"===== PAGE {page_num:03d} [{tier} | chars={char_count} | images={image_count}] =====\n"
            + (raw_text if raw_text else "[NO NATIVE TEXT DETECTED — REVIEW ORIGINAL VISUAL/OCR]")
        )

        page_records.append(
            {
                "page": page_num,
                "tier": tier,
                "charCount": char_count,
                "wordCount": word_count,
                "imageCount": image_count,
                "visualAsset": visual_rel,
            }
        )

    doc.close()

    text_out = out_dir / "text.txt"
    text_out.write_text("\n\n".join(text_blocks) + "\n", encoding="utf-8")

    summary = (
        f"Analyzed {total_pages} page(s): "
        f"{tier1} native-text, {tier3} text+visual, "
        f"{tier2} OCR-recommended, {tier4} scan-fallback."
    )
    report = {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "sourcePdf": pdf_path.name,
        "totalPages": total_pages,
        "tier1NativeTextPages": tier1,
        "tier2OcrRecommendedPages": tier2,
        "tier3TextPlusVisualPages": tier3,
        "tier4ScanFallbackPages": tier4,
        "flaggedReviewPages": flagged_pages,
        "outputTextPath": "extracted/text.txt",
        "exportedVisualCount": exported_visuals,
        "summary": summary,
        "pages": page_records,
    }
    report_out = out_dir / "extraction-report.json"
    report_out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"[pdfInspect] {summary}")
    if flagged_pages:
        print(
            f"[pdfInspect] Flagged {len(flagged_pages)} page(s) for OCR/manual review: "
            f"{flagged_pages[:15]}{'...' if len(flagged_pages) > 15 else ''}"
        )
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="NEXIS Workshop read-only text-first PDF inspector")
    parser.add_argument("--pdf", required=True, help="Source PDF path (read-only)")
    parser.add_argument("--out", required=True, help="Output directory inside Workshop project")
    args = parser.parse_args()

    pdf_path = Path(args.pdf)
    if not pdf_path.is_file():
        sys.stderr.write(f"[pdfInspect] PDF not found: {pdf_path}\n")
        return 1

    analyze_pdf(pdf_path, Path(args.out))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
