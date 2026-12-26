import { NextResponse } from "next/server";
import { summarizeRegistry } from "@/lib/modular/registry";
import { CONTROLLED_TAXONOMY } from "@/lib/modular/taxonomy";
import {
  loadActiveBlueprints,
  loadQuestionBankRegistry,
} from "@/lib/server/modularRuntime";
import { isSupabaseConfigured } from "@/lib/server/supabase";

/**
 * Returns the operational status of the Modular Exam Architecture,
 * Controlled Taxonomy, Question Bank registry, and Supabase persistence.
 * Never exposes database URLs or credentials.
 */
export async function GET() {
  const [registry, blueprints] = await Promise.all([
    loadQuestionBankRegistry(),
    loadActiveBlueprints(),
  ]);
  const audit = summarizeRegistry(registry);
  const supabaseConfigured = isSupabaseConfigured();

  return NextResponse.json({
    database: {
      provider: "supabase",
      configured: supabaseConfigured,
      requiredEnv: supabaseConfigured
        ? []
        : ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
      migrationFile: "supabase/migrations/20261226_modular_question_bank.sql",
    },
    taxonomy: {
      nodeCount: CONTROLLED_TAXONOMY.length,
    },
    registry: audit,
    blueprints: blueprints.map((bp) => ({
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
