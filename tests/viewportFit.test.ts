import assert from "node:assert/strict";
import test from "node:test";
import { isRedundantPrompt } from "@/lib/questionText";
import { computeContainSize } from "@/lib/viewportFit";

test("computeContainSize fits tall portrait YLE image within desktop viewport height without overflow", () => {
  // Portrait book page (1200x1600, aspect 0.75) in wide desktop panel (760x580)
  const rect = computeContainSize(760, 580, 1200, 1600);
  assert.ok(rect);
  assert.equal(rect.height, 580);
  assert.equal(rect.width, 435);
  assert.ok(rect.width <= 760);
  assert.ok(rect.height <= 580);
  // Preserves 3:4 aspect ratio
  assert.ok(Math.abs(rect.width / rect.height - 0.75) < 0.01);
});

test("computeContainSize fits wide landscape YLE scene within narrow mobile viewport width", () => {
  // Landscape scene (1600x1000, aspect 1.6) in narrow mobile upper panel (360x320)
  const rect = computeContainSize(360, 320, 1600, 1000);
  assert.ok(rect);
  assert.equal(rect.width, 360);
  assert.equal(rect.height, 225);
  assert.ok(rect.width <= 360);
  assert.ok(rect.height <= 320);
  assert.ok(Math.abs(rect.width / rect.height - 1.6) < 0.01);
});

test("computeContainSize returns null for zero or invalid dimensions", () => {
  assert.equal(computeContainSize(0, 500, 1000, 1000), null);
  assert.equal(computeContainSize(500, 0, 1000, 1000), null);
  assert.equal(computeContainSize(500, 500, 0, 1000), null);
  assert.equal(computeContainSize(500, 500, -10, 1000), null);
  assert.equal(computeContainSize(Number.NaN, 500, 1000, 1000), null);
});

test("isRedundantPrompt detects placeholder labels while preserving meaningful prompts", () => {
  assert.equal(isRedundantPrompt("Question 1"), true);
  assert.equal(isRedundantPrompt("Question 12."), true);
  assert.equal(isRedundantPrompt("Q3"), true);
  assert.equal(isRedundantPrompt("1."), true);
  assert.equal(isRedundantPrompt(""), true);

  assert.equal(isRedundantPrompt("The boy is holding a ____."), false);
  assert.equal(isRedundantPrompt("1. Favourite sport: ____"), false);
  assert.equal(isRedundantPrompt("Name of the park"), false);
});
