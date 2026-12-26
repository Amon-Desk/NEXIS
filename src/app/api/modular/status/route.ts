import { NextResponse } from "next/server";
import { BUILTIN_BLUEPRINTS } from "@/lib/modular/blueprints";
import { summarizeRegistry } from "@/lib/modular/registry";
import { CONTROLLED_TAXONOMY } from "@/lib/modular/taxonomy";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";
import { isNeonConfigured } from "@/lib/server/neon";

/**
 * Returns the operational status of the Modular Exam Architecture,
 * Controlled Taxonomy, Question Bank registry, and Neon persistence.
 * Never exposes database URLs or credentials.
 */
export async function GET() {
  const registry = await loadQuestionBankRegistry();
  const audit = summarizeRegistry(registry);
  const neonConfigured = isNeonConfigured();

  return NextResponse.json({
    neon: {
      configured: neonConfigured,
      requiredEnv: neonConfigured ? [] : ["NEON_DATABASE_URL"],
      migrationFile: "neon/migrations/001_modular_question_bank.sql",
    },
    taxonomy: {
      nodeCount: CONTROLLED_TAXONOMY.length,
    },
    registry: audit,
    blueprints: BUILTIN_BLUEPRINTS.map((bp) => ({
      blueprintId: bp.blueprintId,
      version: bp.version,
      title: bp.title,
      category: bp.category,
      level: bp.level,
      grade: bp.grade ?? null,
      semester: bp.semester ?? null,
      durationMin: bp.durationMin,
      partCount: bp.parts.length,
    })),
  });
}
