import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

/**
 * Generates a crisp 256x256 Swiss geometric NEXIS Workshop PNG and Windows ICO
 * with zero external dependencies.
 */
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BUILD_DIR = path.join(ROOT, "build");
fs.mkdirSync(BUILD_DIR, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function renderLogo(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = a;
  };
  const fillRect = (x0, y0, w, h, rgb) => {
    for (let y = Math.floor(y0); y < Math.ceil(y0 + h); y++) {
      for (let x = Math.floor(x0); x < Math.ceil(x0 + w); x++) {
        setPx(x, y, rgb[0], rgb[1], rgb[2], 255);
      }
    }
  };

  // Matte charcoal background #0B0C0D
  fillRect(0, 0, size, size, [11, 12, 13]);
  // Outer Swiss border #24272B
  const border = Math.max(2, Math.round(size * 0.03));
  fillRect(0, 0, size, border, [36, 39, 43]);
  fillRect(0, size - border, size, border, [36, 39, 43]);
  fillRect(0, 0, border, size, [36, 39, 43]);
  fillRect(size - border, 0, border, size, [36, 39, 43]);

  // Subtle top jade accent bar #00E599
  const barH = Math.max(4, Math.round(size * 0.06));
  fillRect(border, border, size - border * 2, barH, [0, 229, 153]);

  // Geometric "N" mark in crisp off-white #EDEFF0 + yellow accent block #F4DF39
  const pad = Math.round(size * 0.22);
  const stroke = Math.max(8, Math.round(size * 0.11));
  const innerTop = pad + Math.round(size * 0.04);
  const innerBottom = size - pad;
  const innerH = innerBottom - innerTop;
  const leftX = pad;
  const rightX = size - pad - stroke;

  // Left vertical pillar
  fillRect(leftX, innerTop, stroke, innerH, [237, 239, 240]);
  // Right vertical pillar
  fillRect(rightX, innerTop, stroke, innerH, [237, 239, 240]);
  // Diagonal stroke
  for (let y = innerTop; y < innerBottom; y++) {
    const t = (y - innerTop) / Math.max(1, innerH - 1);
    const cx = leftX + stroke * 0.5 + t * (rightX - leftX);
    fillRect(cx - stroke * 0.55, y, stroke * 1.1, 1, [0, 229, 153]);
  }
  // Small school-yellow corner calibration square
  const dot = Math.max(6, Math.round(size * 0.08));
  fillRect(size - pad - dot, innerTop, dot, dot, [244, 223, 57]);

  return encodePng(size, size, rgba);
}

function buildIcoFromPng(pngBuf, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(1, 4); // count = 1

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(6 + 16, 12);

  return Buffer.concat([header, entry, pngBuf]);
}

const png256 = renderLogo(256);
fs.writeFileSync(path.join(BUILD_DIR, "icon.png"), png256);
fs.writeFileSync(path.join(BUILD_DIR, "icon.ico"), buildIcoFromPng(png256, 256));
console.log("[icon] Generated build/icon.png and build/icon.ico");
