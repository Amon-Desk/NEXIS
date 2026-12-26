import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import zlib from "node:zlib";
import { createInMemoryVocabularyRepository } from "@/lib/server/vocabularyStore";
import { buildVocabularyDryRunReport } from "@/lib/vocab/importValidator";
import {
  parseVocabularyBuffer,
  parseVocabularyText,
  VOCABULARY_QUICK_IMPORT_TEMPLATE,
} from "@/lib/vocab/parsers";

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Minimal ZIP writer (DEFLATE method 8) used solely inside tests to construct
 * real OOXML `.xlsx` buffers without introducing external dependencies.
 */
function buildTestZip(entries: Array<{ name: string; data: string | Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const raw = Buffer.isBuffer(entry.data)
      ? entry.data
      : Buffer.from(entry.data, "utf8");
    const deflated = zlib.deflateRawSync(raw);
    const crc = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(deflated.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, deflated);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(deflated.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + deflated.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function buildMinimalXlsx(sheetXml: string, sharedStringsXml?: string): Buffer {
  const entries: Array<{ name: string; data: string }> = [
    {
      name: "[Content_Types].xml",
      data: '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>',
    },
    {
      name: "xl/worksheets/sheet1.xml",
      data: sheetXml,
    },
  ];
  if (sharedStringsXml) {
    entries.push({ name: "xl/sharedStrings.xml", data: sharedStringsXml });
  }
  return buildTestZip(entries);
}

describe("Vocabulary Import Parsers & Validation", () => {
  it("parses CSV fixture preserving Vietnamese Unicode, quoted commas, multiword phrases, and distinct word senses", () => {
    const fixturePath = path.resolve(
      process.cwd(),
      "tests",
      "fixtures",
      "vocabulary-sample.csv",
    );
    const buffer = fs.readFileSync(fixturePath);
    const parsed = parseVocabularyBuffer("vocabulary-sample.csv", buffer);
    assert.equal(parsed.format, "csv");
    assert.equal(parsed.rows.length, 5);
    assert.equal(parsed.rows[1].fields.word, "look after");
    assert.equal(parsed.rows[1].fields.meaning_vi, "chăm sóc, trông nom");
    assert.equal(parsed.rows[2].fields.part_of_speech, "noun");
    assert.equal(parsed.rows[3].fields.part_of_speech, "verb");

    const report = buildVocabularyDryRunReport({
      sourceFile: "vocabulary-sample.csv",
      parsed,
      batch: {
        category: "certificate",
        certificateLevel: "pet",
        topic: "Travel and Transport",
        setTitle: "Public Transport",
      },
      existing: { entries: [], sets: [], setMemberships: new Map() },
    });

    assert.equal(report.invalidRows, 0);
    assert.equal(report.validRows, 5);
    assert.equal(report.newEntriesCount, 5);
    assert.equal(report.conflictCount, 0);
    assert.equal(report.proposedSets.length, 1);
    assert.equal(report.proposedSets[0].title, "Public Transport");
  });

  it("parses minimal XLSX with sharedStrings and inlineStr while ignoring formulas", () => {
    const sharedStrings = `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <si><t>word</t></si>
  <si><t>meaning_vi</t></si>
  <si><t>departure</t></si>
  <si><t>sự khởi hành</t></si>
</sst>`;
    const sheet = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>0</v></c>
      <c r="B1" t="s"><v>1</v></c>
    </row>
    <row r="2">
      <c r="A2" t="s"><v>2</v></c>
      <c r="B2" t="s"><v>3</v></c>
    </row>
    <row r="3">
      <c r="A3" t="inlineStr"><is><t>platform</t></is></c>
      <c r="B3"><f>HYPERLINK("http://evil")</f><v></v></c>
    </row>
  </sheetData>
</worksheet>`;

    const xlsxBuf = buildMinimalXlsx(sheet, sharedStrings);
    const parsed = parseVocabularyBuffer("vocab.xlsx", xlsxBuf);
    assert.equal(parsed.format, "xlsx");
    assert.equal(parsed.rows.length, 2);
    assert.equal(parsed.rows[0].fields.word, "departure");
    assert.equal(parsed.rows[0].fields.meaning_vi, "sự khởi hành");
    // Formula cell without cached value MUST NOT be executed or accepted as meaning
    assert.equal(parsed.rows[1].fields.word, "platform");
    assert.equal(parsed.rows[1].fields.meaning_vi, "");
    assert.ok(parsed.rows[1].warnings.length > 0);
  });

  it("rejects XLSX files containing DOCTYPE / XXE entities and rejects malformed JSON", () => {
    const evilSheet = `<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><worksheet><sheetData/></worksheet>`;
    const evilXlsx = buildMinimalXlsx(evilSheet);
    assert.throws(() => parseVocabularyBuffer("evil.xlsx", evilXlsx), /DTD|ENTITY|unsafe|forbidden/i);

    assert.throws(
      () => parseVocabularyBuffer("bad.json", Buffer.from("{not json", "utf8")),
      /JSON/i,
    );
  });

  it("parses JSON import, supports per-row unit overrides, flags invalid rows with guidance, and detects intra-batch conflicts", () => {
    const jsonPayload = JSON.stringify({
      entries: [
        { word: "timetable", meaning_vi: "thời khóa biểu", unit: "Unit 1" },
        { word: "", meaning_vi: "thiếu từ" },
        { word: "timetable", meaning_vi: "bảng giờ khác nghĩa" },
        { word: "audio-bad", meaning_vi: "âm thanh lỗi", audio_ref: "javascript:alert(1)" },
        { word: "schoolyard", meaning_vi: "sân trường", unit: "Unit 2" },
      ],
    });
    const parsed = parseVocabularyBuffer("school.json", Buffer.from(jsonPayload, "utf8"));
    const report = buildVocabularyDryRunReport({
      sourceFile: "school.json",
      parsed,
      batch: {
        category: "school",
        grade: 7,
        curriculum: "Global Success",
        semester: 1,
        unit: "Unit 1",
        setTitle: "School Life",
      },
      existing: { entries: [], sets: [], setMemberships: new Map() },
    });

    assert.equal(report.totalRows, 5);
    assert.equal(report.invalidRows, 2);
    assert.ok(report.conflictCount >= 1);
    assert.equal(report.proposedSets.length, 2);
    assert.ok(report.rowDiagnostics.every((d) => d.rowNumber > 0 && d.field && d.problem && d.guidance));
  });
});

describe("Vocabulary Draft Ingestion, Idempotency & STUDIO Safety", () => {
  it("keeps dry-run non-mutating, ingests drafts idempotently, preserves shared entries across sets, and blocks deletion while linked", async () => {
    const repo = createInMemoryVocabularyRepository();
    const csv = Buffer.from(
      [
        "word,meaning_vi,part_of_speech",
        '"passenger","hành khách","noun"',
        '"commute","đi lại hàng ngày","verb"',
      ].join("\n"),
      "utf8",
    );
    const parsed = parseVocabularyBuffer("transport.csv", csv);

    const buildSnapshot = async () => {
      const entries = await repo.listAllEntries();
      const sets = await repo.listSets();
      const setMemberships = new Map<string, Set<string>>();
      for (const s of sets) {
        const detail = await repo.getSetDetail(s.id, { publishedOnly: false });
        if (detail) {
          setMemberships.set(s.id, new Set(detail.entries.map((e) => e.id)));
        }
      }
      return { entries, sets, setMemberships };
    };

    // 1. Dry-run leaves repo empty
    const dryReport1 = buildVocabularyDryRunReport({
      sourceFile: "transport.csv",
      parsed,
      batch: {
        category: "certificate",
        certificateLevel: "pet",
        topic: "Travel",
        setTitle: "Transport Set",
      },
      existing: await buildSnapshot(),
    });
    assert.equal(dryReport1.newEntriesCount, 2);
    assert.equal((await repo.listAllEntries()).length, 0);
    assert.equal((await repo.listSets()).length, 0);

    // 2. Confirm draft ingestion -> stays draft (invisible on published HUB)
    const outcome1 = await repo.ingestDraftBatch(dryReport1, "teacher-1");
    assert.equal(outcome1.createdSets, 1);
    assert.equal(outcome1.insertedEntries, 2);
    assert.equal(
      (await repo.listSets({ category: "certificate", certificateLevel: "pet", status: "published" })).length,
      0,
    );

    // 3. Re-importing same CSV is idempotent (0 new entries, 0 duplicate links)
    const dryReport2 = buildVocabularyDryRunReport({
      sourceFile: "transport.csv",
      parsed,
      batch: {
        category: "certificate",
        certificateLevel: "pet",
        topic: "Travel",
        setTitle: "Transport Set",
      },
      existing: await buildSnapshot(),
    });
    assert.equal(dryReport2.newEntriesCount, 0);
    assert.equal(dryReport2.alreadyInSetCount, 2);
    const outcome2 = await repo.ingestDraftBatch(dryReport2, "teacher-1");
    assert.equal(outcome2.insertedEntries, 0);
    assert.equal(outcome2.attachedItems, 0);
    assert.equal(outcome2.skippedDuplicates, 2);

    // 4. Import same words into a SECOND School set -> reuses existing entries
    const dryReportSchool = buildVocabularyDryRunReport({
      sourceFile: "transport.csv",
      parsed,
      batch: {
        category: "school",
        grade: 8,
        curriculum: "Global Success",
        semester: 1,
        unit: "Unit 3",
        setTitle: "Transport School",
      },
      existing: await buildSnapshot(),
    });
    assert.equal(dryReportSchool.newEntriesCount, 0);
    assert.equal(dryReportSchool.existingMatchesCount, 2);
    assert.equal(dryReportSchool.newAssociationsCount, 2);

    const outcomeSchool = await repo.ingestDraftBatch(dryReportSchool, "teacher-1");
    assert.equal(outcomeSchool.insertedEntries, 0);
    assert.equal(outcomeSchool.reusedEntries, 2);
    assert.equal(outcomeSchool.attachedItems, 2);

    const allEntries = await repo.listAllEntries();
    assert.equal(allEntries.length, 2);
    const passenger = allEntries.find((e) => e.word === "passenger")!;

    // 5. Attempting to globally delete an entry linked to sets MUST throw CONFLICT
    await assert.rejects(
      () => repo.deleteEntrySafely(passenger.id),
      (err: unknown) =>
        Boolean(err && typeof err === "object" && "code" in err && (err as { code: string }).code === "CONFLICT"),
    );

    // 6. Publishing one set makes it visible; unpublishing hides it without deleting entries
    const sets = await repo.listSets();
    const petSet = sets.find((s) => s.title === "Transport Set")!;
    await repo.updateSet(petSet.id, { status: "published" }, "teacher-1");
    assert.equal(
      (await repo.listSets({ category: "certificate", certificateLevel: "pet", status: "published" })).length,
      1,
    );
    await repo.updateSet(petSet.id, { status: "draft" }, "teacher-1");
    assert.equal(
      (await repo.listSets({ category: "certificate", certificateLevel: "pet", status: "published" })).length,
      0,
    );
    assert.equal((await repo.listAllEntries()).length, 2);

    // 7. Removing association from PET set keeps passenger intact in School set
    await repo.removeEntriesFromSet(petSet.id, [passenger.id]);
    const schoolSet = sets.find((s) => s.title === "Transport School")!;
    const schoolDetail = await repo.getSetDetail(schoolSet.id, { publishedOnly: false });
    assert.equal(schoolDetail?.entries.length, 2);
  });
});

describe("STUDIO Quick Import Paste Formats & Import & Publish", () => {
  it("parses universal TSV copy template, Excel headerless TSV, Markdown tables, AI fenced blocks, and minimal 2-column paste", () => {
    // 1. Universal TSV Copy Template
    const fromTemplate = parseVocabularyText(VOCABULARY_QUICK_IMPORT_TEMPLATE);
    assert.equal(fromTemplate.format, "tsv");
    assert.equal(fromTemplate.rows.length, 1);
    assert.equal(fromTemplate.rows[0].fields.word, "journey");
    assert.equal(fromTemplate.rows[0].fields.meaning_vi, "hành trình");
    assert.equal(fromTemplate.rows[0].fields.part_of_speech, "noun");
    assert.equal(fromTemplate.rows[0].fields.ipa, "/ˈdʒɜːni/");
    assert.equal(fromTemplate.rows[0].fields.definition_en, "a trip");
    assert.equal(fromTemplate.rows[0].fields.example, "We went on a journey.");

    // 2. AI-wrapped fenced Markdown table with surrounding prose
    const aiMarkdown = [
      "Here is the vocabulary list:",
      "```markdown",
      "| word | meaning_vi | part_of_speech | ipa |",
      "| --- | --- | --- | --- |",
      "| luggage | hành lý | noun | /ˈlʌɡɪdʒ/ |",
      "| check in | làm thủ tục | phrasal verb | |",
      "```",
      "Let me know if you want more!",
    ].join("\n");
    const parsedMd = parseVocabularyText(aiMarkdown);
    assert.equal(parsedMd.format, "markdown");
    assert.equal(parsedMd.rows.length, 2);
    assert.equal(parsedMd.rows[0].fields.word, "luggage");
    assert.equal(parsedMd.rows[1].fields.word, "check in");
    assert.equal(parsedMd.rows[1].fields.meaning_vi, "làm thủ tục");

    // 3. Headerless 2-column Excel/TSV paste (only word and meaning_vi)
    const minimalTsv = "departure\tsự khởi hành\narrival\tsự đến nơi";
    const parsedMin = parseVocabularyText(minimalTsv);
    assert.equal(parsedMin.format, "tsv");
    assert.equal(parsedMin.rows.length, 2);
    assert.equal(parsedMin.rows[0].fields.word, "departure");
    assert.equal(parsedMin.rows[0].fields.meaning_vi, "sự khởi hành");

    // 4. AI-wrapped JSON array
    const aiJson = [
      "```json",
      '[{"word":"boarding pass","meaning_vi":"thẻ lên máy bay"}]',
      "```",
    ].join("\n");
    const parsedJson = parseVocabularyText(aiJson);
    assert.equal(parsedJson.format, "json");
    assert.equal(parsedJson.rows.length, 1);
    assert.equal(parsedJson.rows[0].fields.word, "boarding pass");
  });

  it("returns created setIds from ingestDraftBatch so Import & Publish publishes only the imported set(s)", async () => {
    const repo = createInMemoryVocabularyRepository();
    const parsed = parseVocabularyText(VOCABULARY_QUICK_IMPORT_TEMPLATE);
    const report = buildVocabularyDryRunReport({
      sourceFile: "quick-paste",
      parsed,
      batch: {
        category: "school",
        grade: 8,
        semester: 1,
        curriculum: "Global Success",
        unit: "Unit 5",
        setTitle: "Unit 5 - Travel",
      },
      existing: { entries: [], sets: [], setMemberships: new Map() },
    });

    const outcome = await repo.ingestDraftBatch(report, "teacher-1");
    assert.equal(outcome.setIds.length, 1);
    assert.equal(outcome.insertedEntries, 1);

    // Still draft until published
    assert.equal(
      (await repo.listSets({ category: "school", grade: 8, semester: 1, status: "published" })).length,
      0,
    );

    // Import & Publish publishes the returned setIds
    const publishedCount = await repo.bulkUpdateSets(
      outcome.setIds,
      { status: "published" },
      "teacher-1",
    );
    assert.equal(publishedCount, 1);
    assert.equal(
      (await repo.listSets({ category: "school", grade: 8, semester: 1, status: "published" })).length,
      1,
    );
  });
});
