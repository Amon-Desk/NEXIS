import assert from "node:assert/strict";
import test from "node:test";
import { createInMemoryVocabularyRepository } from "@/lib/server/vocabularyStore";
import { classifyVocabularyCandidate } from "@/lib/vocab/dedupe";
import {
  isSafeMediaRef,
  normalizeVocabLookupKey,
  normalizeVocabText,
} from "@/lib/vocab/normalize";

test("Unicode NFC normalization and safe media validation preserve Vietnamese & phrases", () => {
  const nfd = "ho\u0323c sinh".normalize("NFD");
  assert.equal(normalizeVocabText(`  ${nfd}   giỏi  `), "học sinh giỏi".normalize("NFC"));
  assert.equal(normalizeVocabLookupKey("Look   After"), "look after");
  assert.equal(isSafeMediaRef("vocab/pet/audio/train.mp3"), true);
  assert.equal(isSafeMediaRef("https://cdn.example.com/a.mp3"), true);
  assert.equal(isSafeMediaRef(""), true);
  assert.equal(isSafeMediaRef("../secret.mp3"), false);
  assert.equal(isSafeMediaRef("javascript:alert(1)"), false);
  assert.equal(isSafeMediaRef("data:text/html,hi"), false);
});

test("Vocabulary Bank supports Certificate & School classification, shared entries, distinct senses, draft isolation, and delete protection", async () => {
  const repo = createInMemoryVocabularyRepository();

  // Create draft sets across Certificate (PET) and School (Grade 8 S1)
  const petSet = await repo.createSet(
    {
      title: "Public Transport",
      category: "certificate",
      certificateLevel: "pet",
      topic: "Travel and Transport",
    },
    "teacher-1",
  );
  const schoolSet = await repo.createSet(
    {
      title: "Teenagers",
      category: "school",
      grade: 8,
      curriculum: "Global Success",
      semester: 1,
      unit: "Unit 3",
    },
    "teacher-1",
  );

  // Draft sets must never appear in published HUB queries
  assert.equal(
    (await repo.listSets({ category: "certificate", certificateLevel: "pet", status: "published" })).length,
    0,
  );
  assert.equal(await repo.getSetDetail(petSet.id, { publishedOnly: true }), null);

  // Minimal valid entry (word + meaning_vi only; all optional fields omitted)
  const { entry: ticket } = await repo.createEntry(
    { word: "ticket", meaningVi: "vé tàu xe" },
    "teacher-1",
    { attachSetId: petSet.id },
  );
  assert.equal(ticket.partOfSpeech, null);
  assert.equal(ticket.ipa, null);
  assert.equal(ticket.audioPath, null);

  // Reuse same entry in School set without duplicating row
  const attached = await repo.attachEntriesToSet(schoolSet.id, [ticket.id]);
  assert.equal(attached, 1);
  assert.equal((await repo.listAllEntries()).length, 1);

  // Distinct senses sharing identical spelling ("book" noun vs "book" verb)
  const { entry: bookNoun } = await repo.createEntry(
    { word: "book", partOfSpeech: "noun", meaningVi: "quyển sách" },
    "teacher-1",
    { attachSetId: petSet.id },
  );
  const { entry: bookVerb } = await repo.createEntry(
    { word: "book", partOfSpeech: "verb", meaningVi: "đặt vé / đặt chỗ" },
    "teacher-1",
    { attachSetId: petSet.id },
  );
  assert.notEqual(bookNoun.id, bookVerb.id);

  // Linguistic conflict detection (same word + same POS + different meaning)
  const conflictCheck = classifyVocabularyCandidate(
    { word: "book", partOfSpeech: "noun", meaningVi: "cuốn vở" },
    await repo.listAllEntries(),
    new Set([petSet.id]),
  );
  assert.equal(conflictCheck.status, "linguistic_conflict");

  // Publish PET set -> visible to HUB; School set remains draft -> hidden
  await repo.updateSet(petSet.id, { status: "published" }, "teacher-1");
  assert.equal(
    (await repo.listSets({ category: "certificate", certificateLevel: "pet", status: "published" })).length,
    1,
  );
  assert.equal(
    (await repo.listSets({ category: "school", grade: 8, semester: 1, status: "published" })).length,
    0,
  );

  // Shared entry global deletion is blocked while referenced by sets
  await assert.rejects(() => repo.deleteEntrySafely(ticket.id), /Cannot delete entry/);

  // Removing entry from PET set must NOT delete it from School set
  await repo.removeEntriesFromSet(petSet.id, [ticket.id]);
  const schoolDetail = await repo.getSetDetail(schoolSet.id);
  assert.equal(schoolDetail?.entries.some((e) => e.id === ticket.id), true);

  // Unpublishing removes set from HUB while preserving all entries
  await repo.updateSet(petSet.id, { status: "draft" }, "teacher-1");
  assert.equal(await repo.getSetDetail(petSet.id, { publishedOnly: true }), null);
  assert.equal((await repo.listAllEntries()).length, 3);
});
