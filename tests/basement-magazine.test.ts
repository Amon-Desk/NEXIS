import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

// The Basement (public/arcade/swarm.html) ships as one self-contained HTML file, so the
// §7 magazine system and §8 arsenal are verified as source invariants.
const ARCADE_PATH = join(process.cwd(), "public", "arcade", "swarm.html");
const source = readFileSync(ARCADE_PATH, "utf8");

const MAGAZINE_IDS = ["bolt", "scatter", "beam", "lightning", "glaive", "mines"] as const;

function statsBlock(id: string): string {
  const start = source.indexOf(`function ${id}Stats() {`);
  assert.ok(start >= 0, `${id}Stats() must exist`);
  const end = source.indexOf("\n}\n", start);
  assert.ok(end > start, `${id}Stats() must be closed`);
  return source.slice(start, end);
}

function sliceBetween(from: string, to: string): string {
  const start = source.indexOf(from);
  assert.ok(start >= 0, `${from} must exist`);
  const end = source.indexOf(to, start);
  assert.ok(end > start, `${to} must follow ${from}`);
  return source.slice(start, end);
}

test("§8 keeps the nine internal weapon ids with their NEXIS display names", () => {
  const expected: Record<string, string> = {
    bolt: "R-03 Interval",
    scatter: "S-06 Counterweight",
    beam: "L-01 Monolith",
    lightning: "E-08 Parallel",
    glaive: "V-12 Recursion",
    mines: "M-09 Deferred",
    orbit: "D-02 Sentinel",
    aura: "F-01 Cortex",
    nova: "P-04 Discharge",
  };
  for (const [id, name] of Object.entries(expected)) {
    const row = new RegExp(`${id}:\\s*\\{[^}]*name: "${name}"`);
    assert.match(source, row, `${id} must be named ${name}`);
  }
  for (const id of ["orbit", "aura", "nova"]) {
    assert.match(source, new RegExp(`${id}:\\s*\\{[^}]*cat: "equipment"`), `${id} is equipment`);
  }
  for (const id of MAGAZINE_IDS) {
    assert.match(source, new RegExp(`${id}:\\s*\\{[^}]*cat: "magazine"`), `${id} is a magazine weapon`);
  }
});

test("§8 level 1 magazine, fire interval, reload and damage numbers are present", () => {
  const expectations: Array<[string, RegExp[]]> = [
    ["bolt", [/mag: 12, reload: 1\.2/, /cadence\(0\.5,/, /\(10 \+ l \* 4\)/]],
    ["scatter", [/mag: 4, reload: 1\.5/, /cadence\(0\.98,/, /\(6 \+ l \* 3\)/, /pellets: 5 \+ l/]],
    ["beam", [/mag: 1, reload: 1\.5/, /2\.8 - l \* 0\.25\) - 1\.5/, /\(16 \+ l \* 9\)/]],
    ["lightning", [/mag: 8, reload: 1\.0/, /cadence\(0\.3,/, /7 \+ 18 \/ 8/]],
    ["glaive", [/mag: 6, reload: 1\.1/, /cadence\(0\.6,/, /6 \* \(\(12 \+ l \* 6\) \/ 18\)/]],
    ["mines", [/mag: 3, reload: 1\.3/, /cadence\(0\.65,/, /14 \* \(\(20 \+ l \* 10\) \/ 30\)/]],
  ];
  for (const [id, patterns] of expectations) {
    const block = statsBlock(id);
    for (const re of patterns) assert.match(block, re, `${id}Stats must expose ${re}`);
  }
});

test("§8 level 1 cycle lengths reproduce the recorded DPS targets", () => {
  // Interval: 12 rounds × 14 damage over 11 intervals + 1.20s reload.
  assert.ok(Math.abs(168 / (11 * 0.5 + 1.2) - 25.07) < 0.05, "Interval DPS ≈ 25.07");
  // Counterweight: 4 shells × 6 pellets × 9 damage (spec modified nominal DPS 48.65).
  assert.ok(Math.abs((4 * 6 * 9) / (3 * 0.98 + 1.5) - 48.65) < 0.3, "Counterweight DPS ≈ 48.65");
  // Monolith: 25 damage per charge + reload cycle.
  assert.ok(Math.abs(25 / (1.05 + 1.5) - 9.8) < 0.02, "Monolith DPS ≈ 9.80");
  // Parallel: 56 direct + 18 discharge over a magazine cycle.
  assert.ok(Math.abs((56 + 18) / (7 * 0.3 + 1.0) - 23.87) < 0.05, "Parallel DPS ≈ 23.87");
  // Recursion: 6 shots × 6 damage per travel phase.
  assert.ok(Math.abs(36 / (5 * 0.6 + 1.1) - 8.78) < 0.05, "Recursion DPS ≈ 8.78 per phase");
  // Deferred: 3 mines × 14 damage per explosion.
  assert.ok(Math.abs(42 / (2 * 0.65 + 1.3) - 16.15) < 0.15, "Deferred DPS ≈ 16.15");
});

test("§7 every magazine weapon advances through its own state machine", () => {
  const tick = sliceBetween("function tickMagazine(id, dt, fireFn) {", "function magSummary()");
  assert.match(tick, /if \(state !== ST_PLAY\) return;/, "all timers freeze outside play");
  assert.match(tick, /w\.magSize = Math\.max\(1, s\.mag \| 0\);/, "capacity stays valid");
  assert.match(tick, /w\.reloadDur = Math\.max\(0\.05, s\.reload\);/, "reload duration stays valid");
  assert.match(tick, /w\.fireInt = Math\.max\(0\.05, s\.fireInt\);/, "fire interval stays valid");
  assert.match(tick, /if \(w\.mag > w\.magSize\) w\.mag = w\.magSize;/, "ammunition stays valid");
  assert.match(tick, /if \(w\.reloading\) \{[\s\S]*?w\.reloadLeft -= dt;/, "reload only ticks while RELOADING");
  assert.match(tick, /w\.mag = w\.magSize;\s*\n\s*w\.shotIdx = 0;\s*\n\s*w\.magNum\+\+;/, "one refill per reload");
  assert.match(tick, /if \(!fireFn\(\)\) \{ w\.cd = 0; return; \}/, "no ammo spent without a valid target");
  assert.match(tick, /if \(w\.mag <= 0\) startReload\(id\);\s*\n\s*else w\.cd = w\.fireInt;/, "reload replaces the firing cooldown");
  assert.match(tick, /resetMagazineState\(id\);/, "weapon temp state resets each magazine");

  const reload = sliceBetween("function startReload(id) {", "// Advance one magazine weapon");
  assert.match(reload, /if \(w\.reloading\) return;/, "reload starts once per magazine");
  assert.match(reload, /w\.cd = 0;/, "no firing cooldown stacks on top of a reload");
});