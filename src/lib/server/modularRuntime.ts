import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { CERTIFICATE_LEVELS, isLevelId } from "@/lib/category";
import { validateExamQuestions } from "@/lib/examValidate";
import { BUILTIN_BLUEPRINTS, findBuiltinBlueprint } from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  type CompileOptions,
  type CompileOutcome,
} from "@/lib/modular/compiler";
import {
  buildRegistryFromExams,
  type SourceExamInput,
} from "@/lib/modular/registry";
import { isExamDataShape, type RegistrySnapshot } from "@/lib/modular/types";
import { listExamOverrideRows } from "@/lib/server/examOverrides";
import {
  saveGeneratedExamToSupabase,
  syncBlueprintsToSupabase,
  syncRegistryToSupabase,
  syncTaxonomyToSupabase,
  type PersistenceOutcome,
} from "@/lib/server/modularStore";
import type { ExamData, LevelId } from "@/types/exam";

const ALL_LEVEL_IDS: readonly LevelId[] = [
  ...CERTIFICATE_LEVELS.map((l) => l.id),
  "school",
];

function examsRoot(): string {
  return path.join(process.cwd(), "data", "exams");
}

/**
 * Loads all valid ExamData files across bundled JSON files and Supabase
 * runtime overrides (overrides win for the same `${level}:${id}`).
 */
export async function loadAllAuthoritativeExams(): Promise<SourceExamInput[]> {
  const byKey = new Map<string, SourceExamInput>();

  // 1. Bundled JSON files
  for (const level of ALL_LEVEL_IDS) {
    let fileNames: string[];
    try {
      const entries = await readdir(path.join(examsRoot(), level), {
        withFileTypes: true,
      });
      fileNames = entries
        .filter((e) => e.isFile() && e.name.endsWith(".json"))
        .map((e) => e.name)
        .sort();
    } catch {
      continue;
    }

    for (const fileName of fileNames) {
      try {
        const raw = await readFile(
          path.join(examsRoot(), level, fileName),
          "utf8",
        );
        const parsed: unknown = JSON.parse(raw);
        if (!isExamDataShape(parsed)) continue;
        if (validateExamQuestions(parsed).length > 0) continue;
        const exam: ExamData = { ...parsed, level };
        byKey.set(`${level}:${exam.id}`, { exam, origin: "bundled" });
      } catch {
        continue;
      }
    }
  }

  // 2. Runtime overrides from Supabase (if configured)
  const overrides = await listExamOverrideRows();
  for (const row of overrides) {
    if (!isLevelId(row.level)) continue;
    if (!isExamDataShape(row.data)) continue;
    if (validateExamQuestions(row.data).length > 0) continue;
    const exam: ExamData = { ...row.data, level: row.level };
    byKey.set(`${row.level}:${exam.id}`, { exam, origin: "override" });
  }

  return [...byKey.values()];
}

/** Builds the live Question Bank & Part Module registry from all source exams. */
export async function loadQuestionBankRegistry(): Promise<RegistrySnapshot> {
  const sources = await loadAllAuthoritativeExams();
  return buildRegistryFromExams(sources);
}

/** Syncs controlled taxonomy, blueprints, and source metadata into Supabase. */
export async function syncModularCatalogToSupabase(): Promise<{
  taxonomy: PersistenceOutcome;
  blueprints: PersistenceOutcome;
  registry: PersistenceOutcome;
  summary: { sources: number; modules: number; questions: number };
}> {
  const snapshot = await loadQuestionBankRegistry();
  const taxonomy = await syncTaxonomyToSupabase();
  const blueprints = await syncBlueprintsToSupabase(BUILTIN_BLUEPRINTS);
  const registry = await syncRegistryToSupabase(snapshot);

  return {
    taxonomy,
    blueprints,
    registry,
    summary: {
      sources: snapshot.sourceCount,
      modules: snapshot.moduleCount,
      questions: snapshot.questionCount,
    },
  };
}

/** Compiles a built-in blueprint and optionally persists the snapshot to Supabase. */
export async function compileAndPersistBlueprint(
  blueprintId: string,
  options: CompileOptions & { persist?: boolean } = {},
): Promise<
  | {
      ok: true;
      outcome: Extract<CompileOutcome, { ok: true }>;
      persistence: PersistenceOutcome;
    }
  | { ok: false; errors: string[] }
> {
  const blueprint = findBuiltinBlueprint(blueprintId);
  if (!blueprint) {
    return {
      ok: false,
      errors: [`Unknown blueprint "${blueprintId}".`],
    };
  }

  const registry = await loadQuestionBankRegistry();
  const compiled = compileExamFromBlueprint(blueprint, registry, options);
  if (!compiled.ok) {
    return compiled;
  }

  const persistence: PersistenceOutcome =
    options.persist === false
      ? { status: "unconfigured", detail: "Persistence skipped by request." }
      : await saveGeneratedExamToSupabase(compiled.instance);

  return {
    ok: true,
    outcome: compiled,
    persistence,
  };
}
