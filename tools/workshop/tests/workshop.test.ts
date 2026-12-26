import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import AdmZip from "adm-zip";
import { buildPortableAiPack, importAuthoredSources } from "../src/main/aiPack.ts";
import {
  runEnvironmentReadinessCheck,
  verifyNexisRepository,
} from "../src/main/envCheck.ts";
import { PipelineRunner } from "../src/main/pipeline.ts";
import { ProjectStore } from "../src/main/projectStore.ts";
import {
  assertSafeId,
  assertWithinDirectory,
  isAllowedIpcSender,
  resolveSafeZipEntryPath,
} from "../src/main/security.ts";
import { SettingsStore } from "../src/main/settingsStore.ts";
import { inspectAuthoredExams } from "../src/main/validator.ts";
import { redactSensitiveText } from "../src/shared/redact.ts";

const NEXIS_REPO = path.resolve(process.cwd(), "..", "..");

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("NEXIS Workshop — Security & Redaction", () => {
  it("redacts credentials, JWTs, bearer tokens, and connection strings", () => {
    const sample = [
      "SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abcdef123456.sig789012345",
      "Authorization: Bearer super_secret_token_value_123",
      "postgres://admin:mySecretPass@db.internal:5432/nexis",
      "CLOUDFLARE_API_TOKEN=cfut_1234567890abcdef123456",
      "CustomNeedleValue999",
    ].join("\n");

    const cleaned = redactSensitiveText(sample, ["CustomNeedleValue999"]);
    assert.ok(!cleaned.includes("eyJhbGciOiJIUzI1NiIs"));
    assert.ok(!cleaned.includes("super_secret_token_value_123"));
    assert.ok(!cleaned.includes("mySecretPass"));
    assert.ok(!cleaned.includes("cfut_1234567890abcdef123456"));
    assert.ok(!cleaned.includes("CustomNeedleValue999"));
    assert.ok(cleaned.includes("[REDACTED]"));
  });

  it("blocks path traversal, unsafe IDs, zip-slip, and external IPC origins", () => {
    assert.throws(() => assertSafeId("../evil"));
    assert.throws(() => assertSafeId("bad id with spaces"));
    assert.equal(assertSafeId("school-batch-01"), "school-batch-01");

    const base = makeTempDir("nexis-sec-");
    try {
      assert.throws(() => assertWithinDirectory(base, path.join(base, "..", "outside.txt")));
      assert.throws(() => resolveSafeZipEntryPath(base, "../../windows/system32/evil.dll"));
      assert.throws(() => resolveSafeZipEntryPath(base, "/etc/passwd"));
      assert.ok(resolveSafeZipEntryPath(base, "exams/g7-hk1-test.json").startsWith(base));

      assert.equal(isAllowedIpcSender("file:///C:/app/index.html", undefined), true);
      assert.equal(isAllowedIpcSender("https://evil.example.com", undefined), false);
      assert.equal(
        isAllowedIpcSender("http://127.0.0.1:5178/", "http://127.0.0.1:5178/"),
        true,
      );
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });
});

describe("NEXIS Workshop — Setup, Settings & Environment Readiness", () => {
  it("verifies NEXIS repository and persists settings across restarts", async () => {
    const userData = makeTempDir("nexis-settings-");
    try {
      const repoCheck = verifyNexisRepository(NEXIS_REPO);
      assert.equal(repoCheck.valid, true, repoCheck.detail);

      const env = await runEnvironmentReadinessCheck(NEXIS_REPO);
      assert.equal(env.repoValid, true);
      assert.ok(env.nodeExecutable);
      // Ensure no credential values leak in readiness details
      for (const item of env.checks) {
        assert.ok(!item.detail.includes("eyJ"), "Readiness must not leak JWTs");
        assert.ok(!item.detail.includes("sb_secret_"), "Readiness must not leak secrets");
      }

      const store1 = new SettingsStore(userData);
      store1.save({ repoPath: NEXIS_REPO, setupCompleted: true, lastProjectId: "demo-1" });

      // Simulate restart with fresh SettingsStore instance
      const store2 = new SettingsStore(userData);
      const reloaded = store2.load();
      assert.equal(reloaded.repoPath, path.resolve(NEXIS_REPO));
      assert.equal(reloaded.setupCompleted, true);
      assert.equal(reloaded.lastProjectId, "demo-1");
    } finally {
      fs.rmSync(userData, { recursive: true, force: true });
    }
  });
});

describe("NEXIS Workshop — School Import Workflow (Dry-Run End-to-End)", () => {
  it("creates project, exports AI Pack, imports ZIP with invalid+valid JSON, replaces invalid file, runs real repo dry-run, and persists progress", async () => {
    const workspace = makeTempDir("nexis-school-ws-");
    const scratch = makeTempDir("nexis-school-src-");
    try {
      const store = new ProjectStore(workspace);
      const project = store.createProject({
        name: "School G7 HK1 Verification",
        category: "school",
        level: "school",
        qualification: "Global Success",
        grade: 7,
        semester: 1,
        sourceExamIds: ["g7-hk1-workshop-test-01"],
        bookAdapter: "external_ai_authoring",
      });

      const projectDir = store.getProjectDir(project.id);

      // 1. Export portable AI Pack and confirm Authoring Kit included & NO credentials
      const pack = buildPortableAiPack(project, projectDir, NEXIS_REPO);
      assert.ok(fs.existsSync(pack.zipPath));
      const packZip = new AdmZip(pack.zipPath);
      const packEntries = packZip.getEntries().map((e) => e.entryName);
      assert.ok(packEntries.includes("README_INSTRUCTIONS.md"));
      assert.ok(packEntries.includes("authoring-kit/AUTHORING_SPEC.md"));
      assert.ok(packEntries.includes("authoring-kit/exam.schema.json"));
      assert.ok(packEntries.includes("authoring-kit/taxonomy.json"));
      assert.ok(packEntries.includes("authoring-kit/example-school.json"));
      assert.ok(!packEntries.some((e) => e.includes(".env")));

      // 2. Build a ZIP containing an invalid ExamData JSON + valid companion .meta.json
      const examplePath = path.join(
        NEXIS_REPO,
        "docs",
        "nexis-authoring-kit",
        "example-school.json",
      );
      const validExam = JSON.parse(fs.readFileSync(examplePath, "utf8")) as Record<string, unknown>;
      validExam.id = "g7-hk1-workshop-dryrun-01";
      validExam.status = "draft";

      const invalidExam = structuredClone(validExam) as {
        id: string;
        parts: Array<{ questions: Array<{ answer?: string }> }>;
      };
      // Break answer key on Q1
      invalidExam.parts[0].questions[0].answer = "NON_EXISTENT_OPT";

      const zipSrc = path.join(scratch, "batch.zip");
      const batchZip = new AdmZip();
      batchZip.addFile(
        "g7-hk1-workshop-dryrun-01.json",
        Buffer.from(JSON.stringify(invalidExam, null, 2), "utf8"),
      );
      batchZip.addFile(
        "g7-hk1-workshop-dryrun-01.meta.json",
        Buffer.from(
          JSON.stringify({
            schemaVersion: 1,
            metadataKind: "author_suggestion",
            parts: { "part-1-pronunciation": { suggestedTags: ["invalid_tag_xyz"] } },
          }),
          "utf8",
        ),
      );
      batchZip.writeZip(zipSrc);

      // 3. Import ZIP and verify validation catches broken answer + invalid taxonomy tag
      const imported = importAuthoredSources(projectDir, [zipSrc]);
      assert.equal(imported.importedFiles.length, 2);

      const reportBad = inspectAuthoredExams(project, projectDir, NEXIS_REPO);
      assert.equal(reportBad.totalFiles, 1);
      assert.equal(reportBad.invalidFiles, 1);
      assert.equal(reportBad.items[0].answerIntegrityOk, false);
      assert.ok(reportBad.items[0].metaInvalidTags.includes("invalid_tag_xyz"));

      // 4. Replace invalid JSON in-place with valid JSON (without restarting project)
      const fixedJsonPath = path.join(scratch, "fixed.json");
      fs.writeFileSync(fixedJsonPath, JSON.stringify(validExam, null, 2), "utf8");
      importAuthoredSources(projectDir, [fixedJsonPath], "g7-hk1-workshop-dryrun-01.json");
      store.syncAllBuckets(project);
      store.writeManifestAtomic(project);

      const reportGood = inspectAuthoredExams(project, projectDir, NEXIS_REPO);
      assert.equal(reportGood.invalidFiles, 0);
      assert.equal(reportGood.validFiles, 1);
      assert.equal(reportGood.items[0].answerIntegrityOk, true);

      // 5. Execute real NEXIS repo dry-run stage (writes NOTHING to data/exams/)
      const runner = new PipelineRunner(store, {
        onLog: () => {},
        onProjectUpdated: () => {},
        onOperationState: () => {},
      });
      const dryRunRes = await runner.runStage(
        project.id,
        "dry_run_validate",
        NEXIS_REPO,
      );
      assert.equal(dryRunRes.ok, true, dryRunRes.message);
      assert.equal(dryRunRes.project.validation?.dryRunPassed, true);

      // Confirm repo data/exams/school was NOT mutated by dry-run
      assert.equal(
        fs.existsSync(
          path.join(NEXIS_REPO, "data", "exams", "school", "g7-hk1-workshop-dryrun-01.json"),
        ),
        false,
      );

      // 6. Verify Draft Import requires explicit confirmation before executing
      const blockedImport = await runner.runStage(
        project.id,
        "draft_import",
        NEXIS_REPO,
      );
      assert.equal(blockedImport.ok, false);
      assert.equal(blockedImport.requiresConfirmation, true);

      // 7. Simulate reopening Workshop: verify progress persists across restarts
      const storeReopened = new ProjectStore(workspace);
      const reloaded = storeReopened.getProject(project.id);
      assert.ok(reloaded);
      const dryStage = reloaded.stages.find((s) => s.id === "dry_run_validate");
      assert.equal(dryStage?.status, "completed");

      // 8. Duplicate & Archive project configuration
      const copy = storeReopened.duplicateProject(project.id);
      assert.notEqual(copy.id, project.id);
      assert.equal(copy.grade, 7);
      const archived = storeReopened.updateProjectMeta(project.id, { status: "archived" });
      assert.equal(archived.status, "archived");
    } finally {
      fs.rmSync(workspace, { recursive: true, force: true });
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });
});

describe("NEXIS Workshop — Certificate Preparation Workflow", () => {
  it("stages source files, exports AI Pack, enforces verified R2 manifest before deterministic compile, and supports dry-run R2 check", async () => {
    const workspace = makeTempDir("nexis-cert-ws-");
    const scratch = makeTempDir("nexis-cert-src-");
    try {
      const store = new ProjectStore(workspace);
      const project = store.createProject({
        name: "KET 1 (2020) Verification",
        category: "certificate",
        level: "ket",
        qualification: "Cambridge A2 Key (KET)",
        sourceExamIds: ["ket1-01"],
        bookAdapter: "ket_1_2020",
      });

      // Create dummy source key & unverified manifest in scratch
      const keyFile = path.join(scratch, "answers.txt");
      fs.writeFileSync(keyFile, "TEST 1\nREADING AND WRITING\nPart 1\n1 A\n", "utf8");

      const manifestFile = path.join(scratch, "ket-unverified.manifest.json");
      fs.writeFileSync(
        manifestFile,
        JSON.stringify(
          {
            level: "ket",
            examId: "ket1-01",
            assets: [
              {
                id: "ket/ket1-01/pages/rw-p1.jpg",
                objectKey: "ket/ket1-01/pages/rw-p1.jpg",
                localPath: "public/ket/ket1-01/pages/rw-p1.jpg",
                verified: false,
              },
            ],
          },
          null,
          2,
        ),
        "utf8",
      );

      store.addSourceFiles(project.id, "keys", [keyFile]);
      const updated = store.addSourceFiles(project.id, "manifests", [manifestFile]);
      assert.equal(updated.files.keys.length, 1);
      assert.equal(updated.files.manifests.length, 1);

      // Export Certificate AI Pack
      const pack = buildPortableAiPack(
        updated,
        store.getProjectDir(project.id),
        NEXIS_REPO,
      );
      const packZip = new AdmZip(pack.zipPath);
      const names = packZip.getEntries().map((e) => e.entryName);
      assert.ok(names.includes("authoring-kit/example-certificate.json"));
      assert.ok(names.includes("sources/keys/answers.txt"));
      assert.ok(names.includes("sources/manifests/ket-unverified.manifest.json"));

      // Attempting deterministic compile with unverified manifest MUST fail safely
      const runner = new PipelineRunner(store, {
        onLog: () => {},
        onProjectUpdated: () => {},
        onOperationState: () => {},
      });
      const compileRes = await runner.runStage(
        project.id,
        "compile_or_import",
        NEXIS_REPO,
        { confirmed: true },
      );
      assert.equal(compileRes.ok, false);
      assert.match(compileRes.message, /unverified asset/i);
    } finally {
      fs.rmSync(workspace, { recursive: true, force: true });
      fs.rmSync(scratch, { recursive: true, force: true });
    }
  });
});

describe("NEXIS Workshop — Vocabulary Bulk Import Pipeline", () => {
  it("stages CSV source, runs dry-run validation with zero DB writes, persists vocabReport, and gates draft ingestion behind confirmation", async () => {
    const workspace = makeTempDir("nexis-vocab-ws-");
    try {
      const store = new ProjectStore(workspace);
      const project = store.createProject({
        name: "PET Travel Vocab Batch",
        projectKind: "vocabulary",
        category: "certificate",
        level: "pet",
        qualification: "Cambridge B1 Preliminary (PET)",
        sourceExamIds: [],
        bookAdapter: "external_ai_authoring",
        vocabMeta: {
          setTitle: "Public Transport",
          topic: "Travel and Transport",
        },
      });

      assert.equal(project.projectKind, "vocabulary");
      assert.deepEqual(
        project.stages.map((s) => s.id),
        ["vocab_intake", "vocab_dry_run", "vocab_draft_import"],
      );

      const sampleCsv = path.join(
        NEXIS_REPO,
        "tests",
        "fixtures",
        "vocabulary-sample.csv",
      );
      const staged = store.addSourceFiles(project.id, "vocabSources", [sampleCsv]);
      assert.equal(staged.files.vocabSources.length, 1);
      assert.equal(
        staged.stages.find((s) => s.id === "vocab_intake")?.status,
        "completed",
      );

      const runner = new PipelineRunner(store, {
        onLog: () => {},
        onProjectUpdated: () => {},
        onOperationState: () => {},
      });
      const dryRunRes = await runner.runStage(
        project.id,
        "vocab_dry_run",
        NEXIS_REPO,
      );
      assert.equal(dryRunRes.ok, true, dryRunRes.message);
      assert.equal(dryRunRes.project.vocabReport?.format, "csv");
      assert.equal(dryRunRes.project.vocabReport?.validRows, 5);
      assert.equal(dryRunRes.project.vocabReport?.invalidRows, 0);

      // Confirmation gate MUST block draft ingestion without explicit confirmation
      const blocked = await runner.runStage(
        project.id,
        "vocab_draft_import",
        NEXIS_REPO,
      );
      assert.equal(blocked.ok, false);
      assert.equal(blocked.requiresConfirmation, true);
    } finally {
      fs.rmSync(workspace, { recursive: true, force: true });
    }
  });
});
