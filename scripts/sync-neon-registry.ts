import { syncModularCatalogToNeon } from "@/lib/server/modularRuntime";
import { isNeonConfigured } from "@/lib/server/neon";

/**
 * Idempotently syncs Controlled Taxonomy, Exam Blueprints, and Question Bank
 * metadata from authoritative source JSONs into Neon PostgreSQL.
 *
 * Preserves manually verified classifications and flags stale hashes when
 * source content has changed.
 */
async function main() {
  if (!isNeonConfigured()) {
    console.error("[sync:neon] NEON_DATABASE_URL is not configured.");
    console.error(
      "Set NEON_DATABASE_URL in .env.local (server-only) and apply migrations first:\n" +
        "  1. neon/migrations/001_modular_question_bank.sql\n" +
        "  2. neon/migrations/002_metadata_lifecycle.sql",
    );
    process.exitCode = 1;
    return;
  }

  const outcome = await syncModularCatalogToNeon();
  console.log("=== NEXIS Neon Registry Synchronization ===");
  console.log(
    `Sources: ${outcome.summary.sources} | Modules: ${outcome.summary.modules} | Questions: ${outcome.summary.questions}`,
  );
  console.log(`Taxonomy   : ${outcome.taxonomy.status}${outcome.taxonomy.detail ? ` (${outcome.taxonomy.detail})` : ""}`);
  console.log(`Blueprints : ${outcome.blueprints.status}${outcome.blueprints.detail ? ` (${outcome.blueprints.detail})` : ""}`);
  console.log(`Registry   : ${outcome.registry.status}${outcome.registry.detail ? ` (${outcome.registry.detail})` : ""}`);

  if (
    outcome.taxonomy.status !== "saved" ||
    outcome.blueprints.status !== "saved" ||
    outcome.registry.status !== "saved"
  ) {
    process.exitCode = 1;
  }
}

void main();
