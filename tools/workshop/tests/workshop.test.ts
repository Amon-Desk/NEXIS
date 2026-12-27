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

describe("NEXIS Workshop — YLE Certificate Ingestion Audit (Starters, Movers, Flyers)", () => {
  const YLE_KEYS: Record<"starters" | "movers" | "flyers", string> = {
    starters: `
TEST 1
LISTENING
Part 1
Anna - girl with kite
Ben - boy on bike
Lucy - girl eating ice cream
Tom - boy with dog
May - girl painting

Part 2
Pat
8
Green
12
ball

Part 3: 1A, 2C, 3B, 4A, 5C

Part 4
Red - duck in pond
Blue - duck under tree
Yellow - duck on boat
Green - duck in bag
Pink - duck on chair

READING & WRITING
Part 1
tick
cross
tick
cross
tick

Part 2
yes
no
yes
yes
no

Part 3
apple
chair
tiger
house
train

Part 4
water
legs
tail
trees
milk

Part 5
garden
three
hat
cake
dog
`,
    movers: `
TEST 1
LISTENING
Part 1
Peter - boy swimming
Jim - boy with towel
Daisy - girl eating apple
Jane - girl reading book
Sally - girl on slide

Part 2
River
14
bus
pancakes
park

Part 3: 1H, 2F, 3B, 4G, 5D
Part 4: 1A, 2B, 3C, 4A, 5B

Part 5
Red - roof
Blue - window
SUN - sign
Green - door
Yellow - car

READING & WRITING
Part 1
a library
a whale
cheese
a balcony
a kangaroo

Part 2: 1B, 2A, 3C, 4B, 5A, 6C

Part 3
forest
laughed
carried
bridge
hungry
A great day in the woods

Part 4
because
some
like
every
most

Part 5
their aunt
ten o'clock
mountain
three hours
sandwiches
tired
hot soup

Part 6
climbing
blue
tree
dog
The boy is holding a kite.
The girl is smiling at the puppy.
`,
    flyers: `
TEST 1
LISTENING
Part 1
Katy - flower seller under umbrella
David - man carrying shopping bag
Richard - man reading newspaper at bus stop
Paul - man with suitcases on bridge
Clare - woman washing windows

Part 2
Cledon
320
film stars
pancakes
flags

Part 3: 1G, 2E, 3C, 4F, 5H
Part 4: 1C, 2B, 3C, 4A, 5B

Part 5
Orange - planet between two large stars
SILVER - box
ALIENS - robot's tablet
Yellow - rocket in the sky
Blue - smaller rock

READING & WRITING
Part 1
factories
police stations
a pizza
a bank
a waiter
stadiums
cereal
salt
artists
honey

Part 2: 1B, 2F, 3D, 4H, 5A

Part 3
once
foggy
tried
minutes
believe
The day the whales arrived

Part 4
because
Some
like
Other
them
every
feed
there
can't
Most

Part 5
phoned / called / rang their school
ten o'clock
shoulder
three hours
biscuits / cookies
cold / wet / tired
hot chocolate

Part 6
in
been
could
so
will
`,
  };

  it("ingests Starters, Movers, and Flyers end-to-end: key parsing, mixed-type compilation, AI Pack template contract, preview validation, and repo dry-run", async () => {
    const cases: Array<{
      level: "starters" | "movers" | "flyers";
      templateId: string;
      fixtureRel: string;
      examId: string;
      expectedParts: number;
      expectedItems: number;
    }> = [
      {
        level: "starters",
        templateId: "starters-2018",
        fixtureRel: "data/exams/starters/st-01.json",
        examId: "st-workshop-audit-01",
        expectedParts: 9,
        expectedItems: 45,
      },
      {
        level: "movers",
        templateId: "movers-2018",
        fixtureRel: "data/exams/movers/mv1-01.json",
        examId: "mv-workshop-audit-01",
        expectedParts: 11,
        expectedItems: 60,
      },
      {
        level: "flyers",
        templateId: "flyers-2018",
        fixtureRel: "data/exams/flyers/fl1-01.json",
        examId: "fl-workshop-audit-01",
        expectedParts: 12,
        expectedItems: 69,
      },
    ];

    for (const c of cases) {
      const workspace = makeTempDir(`nexis-yle-${c.level}-ws-`);
      const scratch = makeTempDir(`nexis-yle-${c.level}-src-`);
      try {
        const store = new ProjectStore(workspace);
        const project = store.createProject({
          name: `YLE ${c.level.toUpperCase()} Audit`,
          category: "certificate",
          level: c.level,
          qualification: `Cambridge ${c.level}`,
          sourceExamIds: [c.examId],
          bookAdapter: "auto_pdf_prep",
        });
        const projectDir = store.getProjectDir(project.id);

        // 1. Stage plain-text answer key
        const keyFile = path.join(scratch, `${c.examId}-keys.txt`);
        fs.writeFileSync(keyFile, YLE_KEYS[c.level], "utf8");
        store.addSourceFiles(project.id, "keys", [keyFile]);

        // 2. Export AI Pack and verify canonical Golden Template & mixed-type instructions
        const pack = buildPortableAiPack(
          store.getProject(project.id)!,
          projectDir,
          NEXIS_REPO,
        );
        const packZip = new AdmZip(pack.zipPath);
        const entries = packZip.getEntries().map((e) => e.entryName);
        assert.ok(
          entries.includes(`authoring-kit/template-${c.templateId}.json`),
          `${c.level} AI Pack must include canonical template JSON`,
        );
        const readme = packZip.readAsText("README_INSTRUCTIONS.md");
        assert.ok(readme.includes(c.templateId));
        if (c.level === "movers" || c.level === "flyers") {
          assert.ok(
            readme.includes("MIXED") && readme.includes("Q6=mcq"),
            `${c.level} AI Pack README must document mixed-type rw-p3 (Q6=mcq)`,
          );
          assert.ok(
            readme.includes("`rw-p4`") && readme.includes("type=mcq (3 options)"),
            `${c.level} AI Pack README must document rw-p4 as 3-option mcq`,
          );
        }

        // 3. Run ai_authoring stage -> parses plain-text key & compiles canonical YLE draft
        const runner = new PipelineRunner(store, {
          onLog: () => {},
          onProjectUpdated: () => {},
          onOperationState: () => {},
        });
        const authorRes = await runner.runStage(
          project.id,
          "ai_authoring",
          NEXIS_REPO,
        );
        assert.ok(authorRes.ok, authorRes.message);

        const keyReportPath = path.join(
          projectDir,
          "reports",
          "yle-answer-key-report.json",
        );
        assert.ok(fs.existsSync(keyReportPath));
        const keyReport = JSON.parse(fs.readFileSync(keyReportPath, "utf8")) as {
          templateId: string;
          blockerCount: number;
        };
        assert.equal(keyReport.templateId, c.templateId);
        assert.equal(keyReport.blockerCount, 0);

        const compiledPath = path.join(projectDir, "authored", `${c.examId}.json`);
        assert.ok(fs.existsSync(compiledPath), `${c.level} draft must be compiled`);
        const compiled = JSON.parse(fs.readFileSync(compiledPath, "utf8")) as {
          templateId: string;
          status: string;
          parts: Array<{
            id: string;
            optionStyle?: string;
            questions: Array<{ type: string; options?: Array<{ id: string }> }>;
          }>;
        };
        assert.equal(compiled.templateId, c.templateId);
        assert.equal(compiled.status, "draft");
        assert.equal(compiled.parts.length, c.expectedParts);

        if (c.level === "starters") {
          const rwp1 = compiled.parts.find((p) => p.id === "rw-p1")!;
          const rwp2 = compiled.parts.find((p) => p.id === "rw-p2")!;
          assert.ok(rwp1.questions.every((q) => q.type === "true_false"));
          assert.ok(rwp2.questions.every((q) => q.type === "true_false"));
        } else {
          // Verify mixed question types in rw-p3: Q1-Q5 fill_blank, Q6 mcq (3 options)
          const rwp3 = compiled.parts.find((p) => p.id === "rw-p3")!;
          assert.equal(rwp3.questions.length, 6);
          for (let i = 0; i < 5; i++) {
            assert.equal(
              rwp3.questions[i].type,
              "fill_blank",
              `${c.level} rw-p3 Q${i + 1} must be fill_blank`,
            );
          }
          assert.equal(
            rwp3.questions[5].type,
            "mcq",
            `${c.level} rw-p3 Q6 must be mcq (mixed-type part)`,
          );
          assert.equal(rwp3.questions[5].options?.length, 3);

          // Verify rw-p4 is compiled as 3-option mcq, NEVER fill_blank
          const rwp4 = compiled.parts.find((p) => p.id === "rw-p4")!;
          assert.equal(rwp4.optionStyle, "abc_horizontal");
          assert.ok(
            rwp4.questions.every(
              (q) => q.type === "mcq" && q.options?.length === 3,
            ),
            `${c.level} rw-p4 must compile every question as 3-option mcq`,
          );
        }

        // 4. Replace with fully calibrated canonical fixture (fresh ID) and run Workshop preview + repo dry-run
        const fixture = JSON.parse(
          fs.readFileSync(path.join(NEXIS_REPO, c.fixtureRel), "utf8"),
        ) as Record<string, unknown>;
        fixture.id = c.examId;
        fixture.status = "draft";
        const calibratedSrc = path.join(scratch, `${c.examId}-calibrated.json`);
        fs.writeFileSync(calibratedSrc, JSON.stringify(fixture, null, 2), "utf8");
        importAuthoredSources(projectDir, [calibratedSrc], `${c.examId}.json`);
        const latestProj = store.getProject(project.id)!;
        store.syncAllBuckets(latestProj);
        store.writeManifestAtomic(latestProj);

        const preview = inspectAuthoredExams(latestProj, projectDir, NEXIS_REPO);
        assert.equal(preview.validFiles, 1, JSON.stringify(preview.items[0]?.errors));
        assert.equal(preview.invalidFiles, 0);
        assert.equal(preview.items[0].templateId, c.templateId);
        assert.equal(preview.items[0].partCount, c.expectedParts);
        assert.equal(preview.items[0].scorableItemCount, c.expectedItems);
        assert.equal(preview.items[0].answerIntegrityOk, true);

        // Execute real repo dry-run via compile_or_import (dryRunOnly: true)
        const dryRunRes = await runner.runStage(
          project.id,
          "compile_or_import",
          NEXIS_REPO,
          { dryRunOnly: true },
        );
        assert.equal(dryRunRes.ok, true, dryRunRes.message);
        assert.equal(dryRunRes.project.validation?.dryRunExecuted, true);
        assert.equal(dryRunRes.project.validation?.dryRunPassed, true);

        // Verify dry-run never mutates data/exams/
        assert.equal(
          fs.existsSync(
            path.join(NEXIS_REPO, "data", "exams", c.level, `${c.examId}.json`),
          ),
          false,
        );
      } finally {
        fs.rmSync(workspace, { recursive: true, force: true });
        fs.rmSync(scratch, { recursive: true, force: true });
      }
    }
  });

  it("blocks YLE format mismatches in Workshop preview and dry-run (mixed-type rw-p3 Q6 as fill_blank, rw-p4 as fill_blank, Starters rw-p1 as mcq)", async () => {
    const mutations: Array<{
      label: string;
      level: "starters" | "movers" | "flyers";
      fixtureRel: string;
      partId: string;
      qIndex: number;
      mutatedQuestion: Record<string, unknown>;
    }> = [
      {
        label: "Movers rw-p3 Q6 compiled as fill_blank instead of mcq",
        level: "movers",
        fixtureRel: "data/exams/movers/mv1-01.json",
        partId: "rw-p3",
        qIndex: 5,
        mutatedQuestion: {
          id: "rw-p3-q6",
          number: 6,
          type: "fill_blank",
          prompt: "Now choose the best name for the story.",
          acceptedAnswers: ["A great day"],
        },
      },
      {
        label: "Movers rw-p4 Q1 compiled as fill_blank instead of mcq",
        level: "movers",
        fixtureRel: "data/exams/movers/mv1-01.json",
        partId: "rw-p4",
        qIndex: 0,
        mutatedQuestion: {
          id: "rw-p4-q1",
          number: 1,
          type: "fill_blank",
          prompt: "Gap 1",
          acceptedAnswers: ["because"],
        },
      },
      {
        label: "Flyers rw-p3 Q6 compiled as fill_blank instead of mcq",
        level: "flyers",
        fixtureRel: "data/exams/flyers/fl1-01.json",
        partId: "rw-p3",
        qIndex: 5,
        mutatedQuestion: {
          id: "rw-p3-q6",
          number: 6,
          type: "fill_blank",
          prompt: "Now choose the best name for the story.",
          acceptedAnswers: ["The day the whales arrived"],
        },
      },
      {
        label: "Flyers rw-p4 Q1 compiled as fill_blank instead of mcq",
        level: "flyers",
        fixtureRel: "data/exams/flyers/fl1-01.json",
        partId: "rw-p4",
        qIndex: 0,
        mutatedQuestion: {
          id: "rw-p4-q1",
          number: 1,
          type: "fill_blank",
          prompt: "Gap 1",
          acceptedAnswers: ["because"],
        },
      },
      {
        label: "Starters rw-p1 Q1 compiled as mcq instead of true_false",
        level: "starters",
        fixtureRel: "data/exams/starters/st-01.json",
        partId: "rw-p1",
        qIndex: 0,
        mutatedQuestion: {
          id: "rw-p1-q1",
          number: 1,
          type: "mcq",
          prompt: "This is a boat.",
          options: [
            { id: "a", text: "Tick" },
            { id: "b", text: "Cross" },
          ],
          answer: "a",
        },
      },
    ];

    for (const m of mutations) {
      const workspace = makeTempDir("nexis-yle-mismatch-ws-");
      try {
        const store = new ProjectStore(workspace);
        const project = store.createProject({
          name: m.label,
          category: "certificate",
          level: m.level,
          qualification: `Cambridge ${m.level}`,
          sourceExamIds: [`${m.level}-mismatch-01`],
          bookAdapter: "external_ai_authoring",
        });
        const projectDir = store.getProjectDir(project.id);
        const exam = JSON.parse(
          fs.readFileSync(path.join(NEXIS_REPO, m.fixtureRel), "utf8"),
        ) as {
          id: string;
          status: string;
          parts: Array<{ id: string; questions: Array<Record<string, unknown>> }>;
        };
        exam.id = `${m.level}-mismatch-01`;
        exam.status = "draft";

        const targetPart = exam.parts.find((p) => p.id === m.partId)!;
        targetPart.questions[m.qIndex] = m.mutatedQuestion;

        fs.writeFileSync(
          path.join(projectDir, "authored", `${exam.id}.json`),
          JSON.stringify(exam, null, 2),
          "utf8",
        );

        const report = inspectAuthoredExams(project, projectDir, NEXIS_REPO);
        assert.equal(report.invalidFiles, 1, `${m.label} must be rejected`);
        assert.equal(report.items[0].answerIntegrityOk, false, m.label);
        assert.ok(
          report.items[0].errors.some(
            (e) => e.includes("QUESTION_TYPE_MISMATCH") && e.includes(m.partId),
          ),
          `${m.label}: expected QUESTION_TYPE_MISMATCH for ${m.partId}, got ${JSON.stringify(report.items[0].errors)}`,
        );

        // Also confirm repo dry-run rejects the mismatched Movers exam cleanly
        if (m.level === "movers" && m.partId === "rw-p3") {
          const runner = new PipelineRunner(store, {
            onLog: () => {},
            onProjectUpdated: () => {},
            onOperationState: () => {},
          });
          const dryRunRes = await runner.runStage(
            project.id,
            "compile_or_import",
            NEXIS_REPO,
            { dryRunOnly: true },
          );
          assert.equal(dryRunRes.project.validation?.dryRunExecuted, true);
          assert.equal(dryRunRes.project.validation?.dryRunPassed, false);
        }
      } finally {
        fs.rmSync(workspace, { recursive: true, force: true });
      }
    }
  });
});
