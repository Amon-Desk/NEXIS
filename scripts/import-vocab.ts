import fs from "node:fs";
import path from "node:path";
import {
  isCertificateLevelId,
  parseSchoolGrade,
  parseSchoolSemester,
} from "@/lib/category";
import { isSupabaseConfigured, supabaseRequest } from "@/lib/server/supabase";
import {
  supabaseVocabularyRepository,
  VocabularyStoreError,
} from "@/lib/server/vocabularyStore";
import {
  buildVocabularyDryRunReport,
  type ExistingVocabularySnapshot,
} from "@/lib/vocab/importValidator";
import { parseVocabularyBuffer } from "@/lib/vocab/parsers";
import type { VocabularyBatchClassification } from "@/lib/vocab/types";

function parseFlag(args: string[], name: string): string | null {
  const prefix = `--${name}=`;
  const eq = args.find((a) => a.startsWith(prefix));
  if (eq) return eq.slice(prefix.length);
  const idx = args.indexOf(`--${name}`);
  if (idx >= 0 && idx + 1 < args.length && !args[idx + 1].startsWith("--")) {
    return args[idx + 1];
  }
  return null;
}

async function loadExistingSnapshot(
  dryRun: boolean,
): Promise<ExistingVocabularySnapshot> {
  if (!isSupabaseConfigured()) {
    return { entries: [], sets: [], setMemberships: new Map() };
  }
  try {
    const [entries, sets, links] = await Promise.all([
      supabaseVocabularyRepository.listAllEntries(),
      supabaseVocabularyRepository.listSets(),
      supabaseRequest<Array<{ set_id: string; entry_id: string }>>({
        method: "GET",
        path: "vocabulary_set_items?select=set_id,entry_id&limit=20000",
      }),
    ]);
    const setMemberships = new Map<string, Set<string>>();
    for (const row of links ?? []) {
      const bucket = setMemberships.get(row.set_id) ?? new Set<string>();
      bucket.add(row.entry_id);
      setMemberships.set(row.set_id, bucket);
    }
    return { entries, sets, setMemberships };
  } catch (error) {
    if (
      error instanceof VocabularyStoreError &&
      (error.code === "UNCONFIGURED" || error.code === "MIGRATION_REQUIRED")
    ) {
      console.warn(`[WARN] ${error.message} Running dry-run against empty bank snapshot.`);
      return { entries: [], sets: [], setMemberships: new Map() };
    }
    const msg = error instanceof Error ? error.message : String(error);
    if (
      dryRun &&
      (error instanceof TypeError || /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(msg))
    ) {
      console.warn(
        `[WARN] Supabase unreachable (${msg}); running offline dry-run against empty bank snapshot.`,
      );
      return { entries: [], sets: [], setMemberships: new Map() };
    }
    throw error;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const confirm = args.includes("--confirm");
  const dryRun = !confirm || args.includes("--dry-run");
  const filePathArg = args.find((a) => !a.startsWith("--"));

  if (!filePathArg) {
    console.error(
      'Usage: npm run import:vocab -- <file.csv|xlsx|json> --category=certificate|school [--level=pet] [--grade=8] [--semester=1] [--curriculum="Global Success"] [--unit="Unit 3"] [--topic="Travel"] [--subtopic="..."] [--set-title="..."] [--report-out=path.json] [--dry-run | --confirm]',
    );
    process.exitCode = 1;
    return;
  }

  const absPath = path.resolve(process.cwd(), filePathArg);
  if (!fs.existsSync(absPath)) {
    console.error(`[FAIL] File not found: ${absPath}`);
    process.exitCode = 1;
    return;
  }

  const category = parseFlag(args, "category") === "school" ? "school" : "certificate";
  const levelFlag = parseFlag(args, "level");
  const gradeFlag = parseFlag(args, "grade");
  const semesterFlag = parseFlag(args, "semester");
  const setTitle =
    parseFlag(args, "set-title") ??
    path.basename(absPath, path.extname(absPath)).replace(/[-_]+/g, " ");

  const batch: VocabularyBatchClassification = {
    category,
    certificateLevel:
      category === "certificate" && isCertificateLevelId(levelFlag)
        ? levelFlag
        : null,
    topic: parseFlag(args, "topic"),
    subtopic: parseFlag(args, "subtopic"),
    grade: category === "school" ? parseSchoolGrade(gradeFlag) : null,
    curriculum: category === "school" ? parseFlag(args, "curriculum") : null,
    semester: category === "school" ? parseSchoolSemester(semesterFlag) : null,
    unit: category === "school" ? parseFlag(args, "unit") : null,
    setTitle,
    description: parseFlag(args, "description"),
  };

  const buffer = fs.readFileSync(absPath);
  const parsed = parseVocabularyBuffer(path.basename(absPath), buffer);
  const existing = await loadExistingSnapshot(dryRun);
  const report = buildVocabularyDryRunReport({
    sourceFile: path.basename(absPath),
    parsed,
    batch,
    existing,
  });

  const reportOut = parseFlag(args, "report-out");
  if (reportOut) {
    const absOut = path.resolve(process.cwd(), reportOut);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }

  console.log(
    `=== NEXIS Vocabulary Import (${report.format.toUpperCase()}, mode=${dryRun ? "DRY-RUN" : "CONFIRM DRAFT"}) ===`,
  );
  console.log(`Source: ${report.sourceFile}`);
  console.log(
    `Rows: total=${report.totalRows}, blankSkipped=${report.emptyRowsSkipped}, valid=${report.validRows}, invalid=${report.invalidRows}`,
  );
  console.log(
    `Classification: newEntries=${report.newEntriesCount}, existingMatches=${report.existingMatchesCount}, newAssociations=${report.newAssociationsCount}, alreadyInSet=${report.alreadyInSetCount}, conflicts=${report.conflictCount}`,
  );
  console.log(
    `Proposed draft set(s): ${report.proposedSets.map((s) => `${s.title} (${s.itemCount})`).join(", ") || "none"}`,
  );

  if (report.rowDiagnostics.length > 0) {
    console.log("\nDiagnostics:");
    for (const d of report.rowDiagnostics.slice(0, 30)) {
      console.log(`  Row ${d.rowNumber} [${d.field}]: ${d.problem} -> ${d.guidance}`);
    }
    if (report.rowDiagnostics.length > 30) {
      console.log(`  ...and ${report.rowDiagnostics.length - 30} more diagnostic(s).`);
    }
  }

  if (dryRun) {
    console.log("\n[DRY-RUN] No database changes were made. Pass --confirm to ingest as draft.");
    if (report.invalidRows > 0) {
      process.exitCode = 1;
    }
    return;
  }

  if (!isSupabaseConfigured()) {
    console.error("[FAIL] Cannot confirm draft ingestion: Supabase env vars are not configured.");
    process.exitCode = 1;
    return;
  }
  if (report.invalidRows > 0 && report.validRows === 0) {
    console.error("[FAIL] Zero valid rows to import.");
    process.exitCode = 1;
    return;
  }

  const outcome = await supabaseVocabularyRepository.ingestDraftBatch(report, null);
  console.log(
    `\n[OK] Draft ingestion completed: createdSets=${outcome.createdSets}, updatedSets=${outcome.updatedSets}, insertedEntries=${outcome.insertedEntries}, reusedEntries=${outcome.reusedEntries}, attachedItems=${outcome.attachedItems}, skippedDuplicates=${outcome.skippedDuplicates}, skippedConflicts=${outcome.skippedConflicts}`,
  );
  console.log("All imported sets remain DRAFT until reviewed and published in Teacher STUDIO.");
}

main().catch((error) => {
  console.error("[FAIL]", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
