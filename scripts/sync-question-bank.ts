import { syncModularCatalogToSupabase } from "@/lib/server/modularRuntime";
import { isSupabaseConfigured } from "@/lib/server/supabase";

/**
 * Idempotently syncs Controlled Taxonomy, Exam Blueprints, and Question Bank
 * metadata from authoritative source JSONs into Supabase PostgreSQL.
 *
 * Preserves manually verified classifications and flags stale hashes when
 * source content has changed.
 */
async function main() {
  if (!isSupabaseConfigured()) {
    console.error(
      "[sync:question-bank] Supabase is not configured in .env.local (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).",
    );
    process.exitCode = 1;
    return;
  }

  const outcome = await syncModularCatalogToSupabase();
  console.log("=== NEXIS Supabase Question Bank Synchronization ===");
  console.log(
    `Sources: ${outcome.summary.sources} | Modules: ${outcome.summary.modules} | Questions: ${outcome.summary.questions}`,
  );
  console.log(
    `Taxonomy   : ${outcome.taxonomy.status}${outcome.taxonomy.detail ? ` (${outcome.taxonomy.detail})` : ""}`,
  );
  console.log(
    `Blueprints : ${outcome.blueprints.status}${outcome.blueprints.detail ? ` (${outcome.blueprints.detail})` : ""}`,
  );
  console.log(
    `Registry   : ${outcome.registry.status}${outcome.registry.detail ? ` (${outcome.registry.detail})` : ""}`,
  );

  if (
    outcome.taxonomy.status !== "saved" ||
    outcome.blueprints.status !== "saved" ||
    outcome.registry.status !== "saved"
  ) {
    process.exitCode = 1;
  }
}

void main();
