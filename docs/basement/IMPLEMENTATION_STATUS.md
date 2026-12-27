# THE BASEMENT V1 — Implementation Status

Companion to `docs/basement/GAMEPLAY_SPEC.md`. Records completed sections, verification
evidence, remaining tasks and unresolved issues for the arcade game
(`public/arcade/swarm.html`). Read `GAMEPLAY_SPEC.md` directly from disk after any context
compaction; this file only tracks progress.

- Upstream revision: `Mirator/roguelite-arcade` commit `cfc675431d473ef0dbb779861e08dd26448653d5` (MIT, `public/arcade/LICENSE`).
- Modified files: `public/arcade/swarm.html`, `tests/basement-magazine.test.ts`, this document.
- Runtime: single self-contained HTML file, no new dependencies, no backend.

## Verification snapshot (last run)

| Check | Command | Result |
|---|---|---|
| Script syntax | `node work/tools/check-arcade-script.mjs` | `script syntax OK (152583 chars)` |
| Magazine invariants | `node --import ./tests/register-paths.mjs --test tests/basement-magazine.test.ts` | 4 pass / 0 fail |
| Types | `npx tsc --noEmit` | exit `0` (clean) |

Pre-existing, unrelated failures (out of scope, untouched): `tests/phase1-simulacrum-fixes.test.ts`
("at least one draft exam") and `tests/pipeline.test.ts` (golden templates `5 !== 4`).

## Section checklist

### §7 Magazine system — done
- `tickMagazine()` runs READY → FIRING → RELOADING → READY per weapon, independent reloads,
  no synchronisation, ammo spent only when `fireFn()` returns `true`.
- Timers freeze whenever `state !== ST_PLAY` (pause, level-up, chest, death, win, title).
- `startReload()` fires once per emptied magazine and clears a leftover firing cooldown;
  refill happens only in the RELOADING → READY branch.
- `fillMagazine()` on acquisition starts full; upgrades keep current ammunition.
- Monolith keeps its dedicated 1.05s charge period on top of the reload.

### §8 Arsenal — done
- Internal ids preserved (`bolt`, `scatter`, `beam`, `lightning`, `glaive`, `mines`, `orbit`, `aura`, `nova`).
- Display names: R-03 Interval, S-06 Counterweight, L-01 Monolith, E-08 Parallel, V-12 Recursion,
  M-09 Deferred, D-02 Sentinel, F-01 Cortex, P-04 Discharge.
- Level 1 numbers (capacity / interval / reload / damage) anchored in the `*Stats()` helpers and
  asserted by `tests/basement-magazine.test.ts`.

### §9 Weapon mechanics — done
- Interval: rounds 1–9 nearest target, final three highest-health target with extra penetration
  (`intervalFinalTarget()`), `noteIntervalHit()` distinct-enemy counter, +2%/enemy capped 20%,
  ascension transfers only the real remaining overkill once (no chains).
- Counterweight: 6 pellets at L1, first three shots shove, final shot `counterweightPull()`
  pulls only enemies already hit this magazine; `scatterCollision()` adds 25% pellet-damage
  collision events (max one per affected enemy per shot) and a single 50% propagation for the
  ascension; elites take 35% knockback, bosses none.
- Monolith: 1 round, capped range bonus from `reloadTravel` gathered while reloading (no damage
  bonus), 0.75s trace at 25% damage with one hit per enemy per trace, ascension reactivates the
  newest trace once at 50% on reload completion.
- Parallel: 8 marks per magazine (non-stacking), single 18-damage discharge budget split across
  eligible recipients, 50% efficiency on a lone marked enemy, evolved unmarked enemies hit
  inside the same budget, ascension transfers a dead enemy's mark once.
- Recursion: 6 projectiles, separate `hitOut` / `hitBack` sets, recall at reload start,
  expired projectiles cannot return, evolution −0.04s per recovery capped at 25% of reload,
  ascension +10% next-magazine damage per recovery capped at 30% and reset afterwards.
- Deferred: 3 payloads attach to hit enemies, all detonate once at reload start, evolution
  drops a dead carrier's payload in place, ascension adds one 25% intersection explosion per
  magazine, no cross-magazine stacking.

### §10 Defensive equipment — done
- Sentinel: orbit blades unchanged, evolved interceptor device flies out/back with an
  interception cooldown and hit cap, ascension lets the returning blade strike one extra target.
- Cortex: unchanged tick/radius progression, evolved bound slow (`slowMul` 0.55, never
  immobilising), ascension lingers 1.4s after leaving the field.
- Discharge: existing pulse architecture, evolved secondary pulse at a reduced share, ascension
  widens reach (shard life/body) inside the evolved damage budget.
- No magazines or reload coupling on equipment. HUD shows cooldown readiness, never ammunition.

### §11 Progression and scaling — done
- Standard → Modified (level-ups) → Specialized (Supply Drop) → Prototype (Prototype Cache).
- Original level caps, passive-pair gates, economy and permanent tree progression preserved.

### §12 Supply drops — done (rebalancing caveat below)
- One reward pipeline, two containers: `CHEST_DROP` (Supply Drop, Evolution) and `CHEST_CACHE`
  (Prototype Cache, Ascension), rendered with distinct silhouettes plus an off-screen edge arrow.
- `placeChest()` guarantees terrain-free, non-overlapping placement (rocks nudged out, enemy
  contact radius cleared, ~190px ≈ 1–2s travel from the player when a reward would land on top).
- `openChest(kind)` collects by contact, freezes gameplay (`ST_CHEST`), consumes the container
  once, offers every eligible Evolution/Ascension and grants exactly one; falls back to ordinary
  `CHEST_REWARDS` when nothing qualifies. The reward screen title and sub-line name the container
  (`SUPPLY DROP` / `PROTOTYPE CACHE`) and the offered tier.
- Boss rewards use the Prototype Cache container; elite drops use Supply Drops (same drop
  chances and event schedule as before — no added reward events).
- Evolution/Ascension are no longer offered as ordinary level-up cards (`buildUpgradeChoices`).

### §13 Enemies — done
- Roster/ids unchanged: Scout, Bulwark, Marksman, Interceptor, Carrier, Mortar, Striker, Custodian.
- Bulwark 42 body + 18 non-regenerating frontal shield inside a 120° arc, overflow to body,
  visible shield arc. Custodian alternates guard (−25% damage) / open (+20% speed) with
  `CUSTODIAN_EHP_FACTOR` keeping the 520 effective HP budget. Marksman charges 0.45s with a
  reticle telegraph before firing. Interceptor keeps its committed dash. Mortar keeps its
  artillery cadence with a telegraphed impact circle. Striker's arming phase deals blast damage
  only (no duplicate contact hit). Carrier keeps 3 offspring.

### §14 Bosses — done
- Five stages, names `REGISTRAR` / `MULTIPLEX` / `FOUNDRY` / `PRISM` / `NULL`, schedule
  (`nextBossAt = 150`), HP `1500 × 2.2^(n-1)` scaling and the charge / burst / spiral / summon
  patterns preserved with unchanged telegraph counts.
- Bosses cannot be knocked back, take bounded slow, and drop a Prototype Cache.

### §15 Emergent buildcrafting — by construction
- No hardcoded synergy bonuses, sets or notifications; combinations emerge from the systems above.

### §16 Gameplay HUD — done
- HP, survival timer, level, XP bar, kills, coins, equipped weapons with tier stars.
- Magazine weapons show compact jade/muted ammo segments (numeric `mag/size` above 8 rounds) and
  an amber reload progress bar; equipment shows a cooldown bar only.

### §17 Persistence — done
- Single versioned namespace `nexis_basement_v1` (`{ version: 1, best, coins, tree, startw,
  mute, dmgnums, tutorial }`), validated field-by-field by `sanitizeSave()`.
- First load without a namespaced save migrates the original `swarm_*` keys once and writes the
  namespaced save immediately, so migration cannot repeat or hand out rewards twice.
- Legacy keys are never deleted or rewritten; unrelated localStorage entries are not touched.

### §18 Mathematical balance — partially verified
- Cycle duration and nominal DPS formulas match the spec table (`tests/basement-magazine.test.ts`
  recomputes them from `*Stats()`). The Counterweight evolved nominal DPS figure was corrected in
  the test from 46.55 to the spec's 48.65.
- Not yet run: the upstream SWARM balance simulation harness (median survival, level-milestone
  timing, boss elimination duration, completion rate comparisons).

## Remaining tasks

1. Run the upstream SWARM balance simulation harness (≥30 seeds per starting weapon, original vs
   modified) and record survival, level-milestone timing, boss elimination time, reload downtime
   and reward cadence.
2. Empirically confirm the §15 buildcrafting pairs and the Counterweight collision / Parallel
   group-damage effective numbers.
3. Confirm the §12 consequence of removing Evolution/Ascension from level-up cards: containers now
   drop only from elites (35%) and bosses, so evolution cadence is lower than upstream. If that
   proves too slow, raise the elite drop chance — do not add new reward events.

## Known limitations / notes

- `tests/basement-magazine.test.ts` is source-invariant based (regex/slice checks against
  `public/arcade/swarm.html`); it validates structure and numbers, not runtime behaviour.
- Behaviour was validated by syntax-checking the embedded script and reading the logic paths, not
  by a browser playtest in this environment.
- `weapons.mines.st.payouts` is unused bookkeeping (the intersection blast is inherently once per
  reload).



