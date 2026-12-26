import path from "node:path";
import { BUILTIN_BLUEPRINTS } from "@/lib/modular/blueprints";
import {
  compileExamFromBlueprint,
  evaluateBlueprintFeasibility,
} from "@/lib/modular/compiler";
import { auditListeningDependencies } from "@/lib/modular/listeningAudit";
import {
  buildClassificationCoverageReport,
  summarizeRegistry,
} from "@/lib/modular/registry";
import { CONTROLLED_TAXONOMY, validateControlledTags } from "@/lib/modular/taxonomy";
import { loadQuestionBankRegistry } from "@/lib/server/modularRuntime";

async function main() {
  const registry = await loadQuestionBankRegistry();
  const summary = summarizeRegistry(registry);
  const coverage = buildClassificationCoverageReport(registry);

  let invalidTagCount = 0;
  for (const mod of registry.modules) {
    const check = validateControlledTags(mod.taxonomyTags);
    invalidTagCount += check.invalid.length;
  }
  for (const q of registry.questions) {
    const check = validateControlledTags(q.taxonomyTags);
    invalidTagCount += check.invalid.length;
  }

  console.log("=== NEXIS Question Bank Retroactive Tagging Audit ===");
  console.log(`Controlled taxonomy nodes : ${CONTROLLED_TAXONOMY.length}`);
  console.log(`Indexed source exams      : ${summary.sourceCount}`);
  console.log(`Listening paper bundles   : ${summary.paperCount}`);
  console.log(`Part modules              : ${summary.moduleCount} (atomic=${summary.atomicModules}, composable=${summary.composableModules}, needs_review=${summary.needsReviewModules})`);
  console.log(`Question bank records     : ${summary.questionCount} (atomic=${summary.atomicQuestions}, composable=${summary.composableQuestions}, needs_review=${summary.needsReviewQuestions})`);
  console.log(`Classification coverage   : modules=${coverage.classifiedModulePct}% classified / ${coverage.verifiedModulePct}% verified | questions=${coverage.classifiedQuestionPct}% classified / ${coverage.verifiedQuestionPct}% verified`);
  console.log(`Uncontrolled tags found   : ${invalidTagCount}`);
  console.log(`By category               :`, summary.byCategory);
  console.log(`By skill                  :`, summary.bySkill);

  console.log("\n=== Blueprint Feasibility & Compilation Dry-Run ===");
  let failures = 0;
  for (const bp of BUILTIN_BLUEPRINTS) {
    const feasibility = evaluateBlueprintFeasibility(bp, registry);
    const res = compileExamFromBlueprint(bp, registry, { seed: "audit-seed-01" });
    if (res.ok) {
      const qCount = res.instance.resolvedExam.parts.reduce(
        (sum, p) => sum + p.questions.length,
        0,
      );
      console.log(
        `[PASS] ${bp.blueprintId} (enabled=${bp.enabledForGeneration}, classifiedFeasible=${feasibility.feasible}, verifiedPoolFeasible=${feasibility.verifiedPoolFeasible}) -> ${res.instance.resolvedExam.parts.length} parts, ${qCount} questions, ${res.instance.provenance.sourceExamIds.length} source exams`,
      );
    } else {
      failures += 1;
      console.error(`[FAIL] ${bp.blueprintId}:`, res.errors.join("; "));
    }
  }

  const listeningAudit = auditListeningDependencies(
    [...registry.sourceExams.values()].map((entry) => entry.exam),
    { publicDir: path.join(process.cwd(), "public") },
  );
  console.log("\n=== Retroactive Listening Paper Dependency Audit ===");
  console.log(
    `Audited audio-dependent exams : ${listeningAudit.auditedExams} | Paper bundles registered: ${listeningAudit.registeredPaperBundles} | Status: ${listeningAudit.passed ? "PASS" : "FAIL"}`,
  );
  console.log(`By audio dependency type      :`, listeningAudit.byAudioDependencyType);
  for (const issue of listeningAudit.issues) {
    console.error(`[LISTENING AUDIT ISSUE] ${issue}`);
  }

  if (invalidTagCount > 0 || failures > 0 || !listeningAudit.passed) {
    process.exitCode = 1;
  }
}

void main();
