import os
import fitz  # pymupdf
from PIL import Image, ImageFilter


def pdf_to_trimmed_images(
    pdf_path,
    output_dir,
    pages,
    zoom=2.0,
    padding=12,
    white_threshold=235,
    top_cut_ratio=0.10,
    bottom_cut_ratio=0.04,
):
    os.makedirs(output_dir, exist_ok=True)
    doc = fitz.open(pdf_path)
    mat = fitz.Matrix(zoom, zoom)

    for p in pages:
        page = doc[p - 1]
        pix = page.get_pixmap(matrix=mat)
        im = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)

        w, h = im.size
        top_px = int(h * top_cut_ratio)
        bottom_px = int(h * (1.0 - bottom_cut_ratio))
        im = im.crop((0, top_px, w, bottom_px))

        # Khử nhiễu scan nhẹ và chuyển vùng nền sáng thành trắng hẳn
        gray = im.convert("L").filter(ImageFilter.MedianFilter(size=3))
        mask = gray.point(lambda x: 0 if x > white_threshold else 255)
        bbox = mask.getbbox()

        if bbox:
            left = max(0, bbox[0] - padding)
            top = max(0, bbox[1] - padding)
            right = min(im.width, bbox[2] + padding)
            bottom = min(im.height, bbox[3] + padding)
            im = im.crop((left, top, right, bottom))

        out_path = os.path.join(output_dir, f"page-{p:02d}.png")
        im.save(out_path, quality=92)
        print(f"Đã xuất & cắt: {out_path} ({im.width}x{im.height})")

    doc.close()


if __name__ == "__main__":
    pdf_file = "raw images/cambridge_english_starters_1_SB_2018.pdf"

    # (output_dir, first_page, end_page_exclusive, enabled)
    jobs = [
        # Test 1: trang 5 -> 17 (tạm tắt để không đè ảnh st-01 đã căn tọa độ)
        ("raw images/st-01", 5, 18, False),
        # Test 2: trang 18 -> 30
        ("raw images/st-02", 18, 31, True),
        # Test 3: trang 31 -> 43
        ("raw images/st-03", 31, 44, True),
    ]

    for output_dir, start_page, end_page, enabled in jobs:
        if not enabled:
            print(f"Bỏ qua (đang tắt): {output_dir}")
            continue
        pdf_to_trimmed_images(pdf_file, output_dir, pages=list(range(start_page, end_page)))