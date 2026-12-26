import zlib from "node:zlib";
import { normalizeVocabText } from "./normalize";
import { VOCABULARY_QUICK_IMPORT_TEMPLATE } from "./types";

export { VOCABULARY_QUICK_IMPORT_TEMPLATE };

export type VocabularyImportFormat = "csv" | "tsv" | "xlsx" | "json" | "markdown";

const DEFAULT_POSITIONAL_HEADERS = [
  "word",
  "meaning_vi",
  "part_of_speech",
  "ipa",
  "definition_en",
  "example",
] as const;

export interface ParsedVocabularyRawRow {
  /** 1-based row number in the source spreadsheet / JSON array. */
  rowNumber: number;
  fields: Record<string, string>;
  /** True when every mapped cell was blank (skipped cleanly in validator). */
  isBlank: boolean;
  /** Optional parser-level warnings (e.g. formula cell without cached value). */
  warnings: string[];
}

export interface ParsedVocabularyFile {
  format: VocabularyImportFormat;
  rows: ParsedVocabularyRawRow[];
  /** Optional metadata block supplied by JSON `{ set: {...}, entries: [...] }`. */
  jsonSetMeta?: Record<string, unknown>;
}

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 256;
const MAX_UNCOMPRESSED_BYTES = 25 * 1024 * 1024;
const MAX_COMPRESSION_RATIO = 100;

const HEADER_ALIASES: Record<string, string> = {
  word: "word",
  term: "word",
  phrase: "word",
  english: "word",
  vocabulary: "word",
  vocab: "word",
  meaning_vi: "meaning_vi",
  meaning: "meaning_vi",
  vietnamese: "meaning_vi",
  vietnamese_meaning: "meaning_vi",
  meaningvi: "meaning_vi",
  translation: "meaning_vi",
  part_of_speech: "part_of_speech",
  pos: "part_of_speech",
  partofspeech: "part_of_speech",
  type: "part_of_speech",
  word_type: "part_of_speech",
  definition_en: "definition_en",
  definition: "definition_en",
  definitionen: "definition_en",
  example: "example",
  example_sentence: "example",
  examplesentence: "example",
  sentence: "example",
  ipa: "ipa",
  pronunciation: "ipa",
  phonetic: "ipa",
  topic: "topic",
  subtopic: "subtopic",
  unit: "unit",
  source: "source",
  source_info: "source",
  audio_ref: "audio_ref",
  audio_path: "audio_ref",
  audio: "audio_ref",
  image_ref: "image_ref",
  image_path: "image_ref",
  image: "image_ref",
  accepted_alternatives: "accepted_alternatives",
  alternatives: "accepted_alternatives",
};

function canonicalHeaderKey(raw: string): string {
  const normalized = normalizeVocabText(raw)
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
  return HEADER_ALIASES[normalized] ?? normalized;
}

export function detectVocabularyFormat(fileName: string): VocabularyImportFormat | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".tsv") || lower.endsWith(".txt")) return "tsv";
  if (lower.endsWith(".xlsx")) return "xlsx";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) return "markdown";
  return null;
}

/**
 * RFC-4180 delimited record parser supporting `,` (CSV) and `\t` (TSV),
 * preserving UTF-8 Vietnamese Unicode, quoted delimiters, escaped double
 * quotes (`""`), and embedded line breaks.
 */
export function parseDelimitedRecords(input: string, delimiter: "," | "\t"): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      continue;
    }
    if (ch === delimiter) {
      row.push(field);
      field = "";
      continue;
    }
    if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }
    if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }
    field += ch;
  }

  if (inQuotes) {
    throw new Error(
      delimiter === "\t"
        ? "Malformed TSV: unclosed quoted field."
        : "Malformed CSV: unclosed quoted field.",
    );
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * RFC-4180 CSV parser preserving UTF-8 Vietnamese Unicode, quoted commas,
 * escaped double quotes (`""`), and embedded line breaks.
 */
export function parseCsvRecords(input: string): string[][] {
  return parseDelimitedRecords(input, ",");
}

function isHeaderRow(cells: string[]): boolean {
  const mapped = cells.map(canonicalHeaderKey);
  return mapped.includes("word") || mapped.includes("meaning_vi");
}

function rowsFromMatrix(
  matrix: string[][],
  rowWarnings?: Map<number, string[]>,
  options?: { allowHeaderless?: boolean },
): ParsedVocabularyRawRow[] {
  if (matrix.length === 0) return [];

  const firstNonEmptyIdx = matrix.findIndex((r) => r.some((c) => c.trim().length > 0));
  if (firstNonEmptyIdx < 0) return [];

  const firstRow = matrix[firstNonEmptyIdx];
  const hasHeaders = isHeaderRow(firstRow);

  if (!hasHeaders && !options?.allowHeaderless) {
    const headers = firstRow.map(canonicalHeaderKey);
    const out: ParsedVocabularyRawRow[] = [];
    for (let r = firstNonEmptyIdx + 1; r < matrix.length; r += 1) {
      const cells = matrix[r];
      const fields: Record<string, string> = {};
      let nonEmpty = false;
      for (let c = 0; c < headers.length; c += 1) {
        const key = headers[c];
        if (!key) continue;
        const val = typeof cells[c] === "string" ? cells[c] : "";
        if (val.trim().length > 0) nonEmpty = true;
        fields[key] = val;
      }
      out.push({
        rowNumber: r + 1,
        fields,
        isBlank: !nonEmpty,
        warnings: rowWarnings?.get(r + 1) ?? [],
      });
    }
    return out;
  }

  const headers = hasHeaders
    ? firstRow.map(canonicalHeaderKey)
    : firstRow.map((_, idx) => DEFAULT_POSITIONAL_HEADERS[idx] ?? `col_${idx + 1}`);
  const startRow = hasHeaders ? firstNonEmptyIdx + 1 : firstNonEmptyIdx;
  const out: ParsedVocabularyRawRow[] = [];

  for (let r = startRow; r < matrix.length; r += 1) {
    const cells = matrix[r];
    const fields: Record<string, string> = {};
    let nonEmpty = false;
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (!key) continue;
      const val = typeof cells[c] === "string" ? cells[c] : "";
      if (val.trim().length > 0) nonEmpty = true;
      fields[key] = val;
    }
    out.push({
      rowNumber: r + 1,
      fields,
      isBlank: !nonEmpty,
      warnings: rowWarnings?.get(r + 1) ?? [],
    });
  }
  return out;
}

export function parseCsvVocabulary(
  text: string,
  options?: { allowHeaderless?: boolean },
): ParsedVocabularyFile {
  const matrix = parseCsvRecords(text);
  if (matrix.length === 0) {
    throw new Error("CSV file is empty.");
  }
  return {
    format: "csv",
    rows: rowsFromMatrix(matrix, undefined, options),
  };
}

export function parseTsvVocabulary(
  text: string,
  options?: { allowHeaderless?: boolean },
): ParsedVocabularyFile {
  const matrix = parseDelimitedRecords(text, "\t");
  if (matrix.length === 0) {
    throw new Error("TSV input is empty.");
  }
  return {
    format: "tsv",
    rows: rowsFromMatrix(matrix, undefined, options),
  };
}

function splitMarkdownTableLine(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) {
    trimmed = trimmed.slice(0, -1);
  }
  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i += 1;
    } else if (ch === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function isMarkdownSeparatorLine(line: string): boolean {
  const cells = splitMarkdownTableLine(line);
  return (
    cells.length >= 2 &&
    cells.every((cell) => /^:?-{2,}:?$/.test(cell.replace(/\s+/g, "")))
  );
}

export function parseMarkdownVocabulary(text: string): ParsedVocabularyFile {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const tableLines: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (tableLines.length > 0) break;
      continue;
    }
    if (trimmed.includes("|")) {
      tableLines.push(trimmed);
    } else if (tableLines.length > 0) {
      break;
    }
  }

  if (tableLines.length < 2) {
    throw new Error("Markdown table must contain a header row and at least one data row.");
  }

  const matrix: string[][] = [];
  for (const line of tableLines) {
    if (isMarkdownSeparatorLine(line)) continue;
    matrix.push(splitMarkdownTableLine(line));
  }

  if (matrix.length === 0) {
    throw new Error("Markdown table contains no readable rows.");
  }

  return {
    format: "markdown",
    rows: rowsFromMatrix(matrix, undefined, { allowHeaderless: true }),
  };
}

/**
 * Extracts content from an outer fenced code block (common when pasting from
 * ChatGPT, Claude, or Gemini) if one is present.
 */
function stripCodeFence(raw: string): { content: string; fenceLang: string | null } {
  const trimmed = raw.replace(/^\uFEFF/, "").trim();
  const match = /^```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)\r?\n```$/m.exec(trimmed);
  if (match) {
    return {
      fenceLang: match[1].trim().toLowerCase() || null,
      content: match[2].trim(),
    };
  }
  // Also handle AI replies with short prose above/below a single fenced block.
  const embedded = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)\r?\n```/.exec(trimmed);
  if (embedded) {
    return {
      fenceLang: embedded[1].trim().toLowerCase() || null,
      content: embedded[2].trim(),
    };
  }
  return { content: trimmed, fenceLang: null };
}

/**
 * Auto-detects and parses direct pasted vocabulary data from external AI
 * assistants, Excel/Google Sheets (TSV), CSV, Markdown tables, or JSON.
 */
export function parseVocabularyText(rawText: string): ParsedVocabularyFile {
  const { content, fenceLang } = stripCodeFence(rawText);
  if (!content) {
    throw new Error("Dữ liệu dán trống. Vui lòng dán danh sách từ vựng hoặc tải tệp lên.");
  }

  // 1. JSON
  if (
    fenceLang === "json" ||
    content.startsWith("[") ||
    content.startsWith("{")
  ) {
    return parseJsonVocabulary(content);
  }

  // 2. Markdown pipe table
  const nonEmptyLines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const hasMarkdownSeparator = nonEmptyLines.some((line) => isMarkdownSeparatorLine(line));
  if (
    hasMarkdownSeparator ||
    (fenceLang === "md" || fenceLang === "markdown") &&
      nonEmptyLines.filter((l) => l.includes("|")).length >= 2
  ) {
    return parseMarkdownVocabulary(content);
  }

  // 3. TSV / Excel clipboard paste
  const firstLine = nonEmptyLines[0] ?? "";
  if (
    fenceLang === "tsv" ||
    firstLine.includes("\t") ||
    nonEmptyLines.slice(0, 5).some((l) => l.includes("\t"))
  ) {
    return parseTsvVocabulary(content, { allowHeaderless: true });
  }

  // 4. Pipe-delimited without separator row (e.g. simple AI markdown table)
  if (nonEmptyLines.length >= 2 && nonEmptyLines.every((l) => l.includes("|"))) {
    return parseMarkdownVocabulary(content);
  }

  // 5. CSV fallback
  return parseCsvVocabulary(content, { allowHeaderless: true });
}

function decodeXmlEntities(raw: string): string {
  return raw.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_m, entity: string) => {
    switch (entity) {
      case "amp":
        return "&";
      case "lt":
        return "<";
      case "gt":
        return ">";
      case "quot":
        return '"';
      case "apos":
        return "'";
      default: {
        if (entity.startsWith("#x")) {
          const code = Number.parseInt(entity.slice(2), 16);
          return Number.isFinite(code) ? String.fromCodePoint(code) : "";
        }
        const code = Number.parseInt(entity.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : "";
      }
    }
  });
}

function assertSafeXml(xml: string, entryName: string): void {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error(`Unsafe XML declaration detected in "${entryName}".`);
  }
}

function colRefToIndex(cellRef: string): number {
  const letters = cellRef.replace(/\d+/g, "").toUpperCase();
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, index - 1);
}

/** Minimal hardened ZIP reader supporting Stored (0) & Deflate (8) entries only. */
function readZipEntries(buffer: Buffer): Map<string, Buffer> {
  if (buffer.length > MAX_FILE_BYTES) {
    throw new Error("XLSX file exceeds maximum allowed size (15 MB).");
  }

  // Locate End of Central Directory signature (0x06054b50) from end of file.
  const minEocd = Math.max(0, buffer.length - 65557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minEocd; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Invalid XLSX file: not a valid ZIP archive.");
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error(`XLSX archive contains too many entries (${totalEntries}).`);
  }

  const files = new Map<string, Buffer>();
  let totalUncompressed = 0;
  let cursor = cdOffset;

  for (let i = 0; i < totalEntries; i += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("Invalid XLSX archive: corrupt central directory.");
    }
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);

    const name = buffer.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");
    cursor += 46 + nameLen + extraLen + commentLen;

    // Reject path traversal & ignore macros/vbaProject completely.
    if (name.includes("..") || name.includes("\\")) {
      throw new Error(`Unsafe archive entry path "${name}".`);
    }
    if (/vbaproject|macros|activex/i.test(name)) {
      continue;
    }

    // Only extract the small set of OOXML files needed for static cell text.
    const needed =
      name === "xl/workbook.xml" ||
      name === "xl/_rels/workbook.xml.rels" ||
      name === "xl/sharedStrings.xml" ||
      /^xl\/worksheets\/sheet\d+\.xml$/i.test(name);
    if (!needed) continue;

    if (compressedSize > 0 && uncompressedSize / compressedSize > MAX_COMPRESSION_RATIO) {
      throw new Error(`XLSX entry "${name}" exceeded safe compression ratio.`);
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
      throw new Error("XLSX expanded content exceeds maximum safe limit (25 MB).");
    }

    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`Invalid XLSX local header for "${name}".`);
    }
    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = buffer.subarray(dataStart, dataStart + compressedSize);

    let extracted: Buffer;
    if (method === 0) {
      extracted = Buffer.from(rawSlice);
    } else if (method === 8) {
      extracted = zlib.inflateRawSync(rawSlice, {
        maxOutputLength: MAX_UNCOMPRESSED_BYTES,
      });
    } else {
      throw new Error(`Unsupported compression method (${method}) in XLSX.`);
    }
    files.set(name, extracted);
  }

  return files;
}

function parseSharedStrings(xml: string): string[] {
  assertSafeXml(xml, "xl/sharedStrings.xml");
  const list: string[] = [];
  const siRegex = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/gi;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const body = siMatch[1];
    const parts: string[] = [];
    const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(body)) !== null) {
      parts.push(decodeXmlEntities(tMatch[1]));
    }
    list.push(parts.join(""));
  }
  return list;
}

function resolveFirstSheetPath(files: Map<string, Buffer>): string {
  const wbBuf = files.get("xl/workbook.xml");
  const relsBuf = files.get("xl/_rels/workbook.xml.rels");
  if (wbBuf && relsBuf) {
    const wbXml = wbBuf.toString("utf8");
    const relsXml = relsBuf.toString("utf8");
    assertSafeXml(wbXml, "xl/workbook.xml");
    assertSafeXml(relsXml, "xl/_rels/workbook.xml.rels");

    const sheetMatch = /<sheet[^>]*r:id="([^"]+)"/i.exec(wbXml);
    if (sheetMatch) {
      const targetId = sheetMatch[1];
      const relRegex = /<Relationship\b[^>]*>/gi;
      let relMatch: RegExpExecArray | null;
      while ((relMatch = relRegex.exec(relsXml)) !== null) {
        const tag = relMatch[0];
        if (tag.includes(`Id="${targetId}"`)) {
          const targetMatch = /Target="([^"]+)"/i.exec(tag);
          if (targetMatch) {
            const cleaned = targetMatch[1].replace(/^\/+/, "");
            const fullKey = cleaned.startsWith("xl/") ? cleaned : `xl/${cleaned}`;
            if (files.has(fullKey)) return fullKey;
          }
        }
      }
    }
  }
  if (files.has("xl/worksheets/sheet1.xml")) {
    return "xl/worksheets/sheet1.xml";
  }
  const anySheet = [...files.keys()].find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
  if (!anySheet) {
    throw new Error("XLSX workbook does not contain a readable worksheet.");
  }
  return anySheet;
}

/**
 * Zero-dependency hardened OOXML `.xlsx` parser.
 * Reads ONLY static cell values from the first worksheet; never executes macros
 * or evaluates formulas.
 */
export function parseXlsxVocabulary(buffer: Buffer): ParsedVocabularyFile {
  const files = readZipEntries(buffer);
  const sharedStrings = files.has("xl/sharedStrings.xml")
    ? parseSharedStrings(files.get("xl/sharedStrings.xml")!.toString("utf8"))
    : [];

  const sheetPath = resolveFirstSheetPath(files);
  const sheetXml = files.get(sheetPath)!.toString("utf8");
  assertSafeXml(sheetXml, sheetPath);

  const matrix: string[][] = [];
  const rowWarnings = new Map<number, string[]>();
  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/gi;
  let rowMatch: RegExpExecArray | null;
  let fallbackRowNum = 0;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    fallbackRowNum += 1;
    const rowBody = rowMatch[1];
    const rowValues: string[] = [];
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/gi;
    let cellMatch: RegExpExecArray | null;
    let fallbackCol = 0;

    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const attrs = cellMatch[1];
      const cellBody = cellMatch[2] ?? "";
      const refMatch = /\br="([A-Z]+\d+)"/i.exec(attrs);
      const typeMatch = /\bt="([^"]+)"/i.exec(attrs);
      const colIndex = refMatch ? colRefToIndex(refMatch[1]) : fallbackCol;
      fallbackCol = colIndex + 1;
      const cellType = typeMatch ? typeMatch[1] : "";

      const hasFormula = /<f\b/i.test(cellBody);
      let cellText = "";

      if (cellType === "inlineStr") {
        const parts: string[] = [];
        const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(cellBody)) !== null) {
          parts.push(decodeXmlEntities(tMatch[1]));
        }
        cellText = parts.join("");
      } else {
        const vMatch = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/i.exec(cellBody);
        const rawVal = vMatch ? decodeXmlEntities(vMatch[1]) : "";
        if (cellType === "s") {
          const idx = Number.parseInt(rawVal, 10);
          cellText = Number.isInteger(idx) && idx >= 0 ? (sharedStrings[idx] ?? "") : "";
        } else if (cellType === "b") {
          cellText = rawVal === "1" ? "true" : "false";
        } else {
          cellText = rawVal;
        }
      }

      if (hasFormula && !cellText.trim()) {
        const list = rowWarnings.get(fallbackRowNum) ?? [];
        list.push(
          "Formula cell has no cached static value; formulas are never executed. Paste values only in Excel.",
        );
        rowWarnings.set(fallbackRowNum, list);
      }

      while (rowValues.length < colIndex) rowValues.push("");
      rowValues[colIndex] = cellText;
    }

    matrix.push(rowValues);
  }

  if (matrix.length === 0) {
    throw new Error("XLSX worksheet contains no rows.");
  }

  return {
    format: "xlsx",
    rows: rowsFromMatrix(matrix, rowWarnings),
  };
}

export function parseJsonVocabulary(text: string): ParsedVocabularyFile {
  const cleaned = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (error) {
    throw new Error(`Malformed JSON: ${(error as Error).message}`);
  }

  let items: unknown[] | null = null;
  let jsonSetMeta: Record<string, unknown> | undefined;

  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.entries)) {
      items = obj.entries;
      if (obj.set && typeof obj.set === "object" && !Array.isArray(obj.set)) {
        jsonSetMeta = obj.set as Record<string, unknown>;
      }
    }
  }

  if (!items) {
    throw new Error(
      'JSON must be an array of vocabulary objects or an object with an "entries" array.',
    );
  }

  const rows: ParsedVocabularyRawRow[] = items.map((entry, idx) => {
    const rowNumber = idx + 1;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return {
        rowNumber,
        fields: {},
        isBlank: false,
        warnings: ["Row must be a JSON object."],
      };
    }
    const fields: Record<string, string> = {};
    let nonEmpty = false;
    for (const [k, v] of Object.entries(entry as Record<string, unknown>)) {
      const key = canonicalHeaderKey(k);
      if (Array.isArray(v)) {
        const joined = v.filter((x) => typeof x === "string").join("|");
        if (joined.trim()) nonEmpty = true;
        fields[key] = joined;
      } else if (v === null || v === undefined) {
        fields[key] = "";
      } else if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        const str = String(v);
        if (str.trim()) nonEmpty = true;
        fields[key] = str;
      } else {
        fields[key] = "";
      }
    }
    return {
      rowNumber,
      fields,
      isBlank: !nonEmpty,
      warnings: [],
    };
  });

  return {
    format: "json",
    rows,
    jsonSetMeta,
  };
}

export function parseVocabularyBuffer(
  fileName: string,
  buffer: Buffer,
): ParsedVocabularyFile {
  if (buffer.length > MAX_FILE_BYTES) {
    throw new Error("Input file exceeds maximum allowed size (15 MB).");
  }
  const format = detectVocabularyFormat(fileName);
  if (!format) {
    throw new Error(
      `Unsupported file format for "${fileName}". Use .csv, .tsv, .txt, .md, .xlsx, or .json.`,
    );
  }
  if (format === "xlsx") return parseXlsxVocabulary(buffer);
  const text = buffer.toString("utf8");
  if (format === "json") return parseJsonVocabulary(text);
  if (format === "markdown") return parseMarkdownVocabulary(text);
  if (format === "tsv") return parseTsvVocabulary(text, { allowHeaderless: true });
  return parseCsvVocabulary(text);
}
