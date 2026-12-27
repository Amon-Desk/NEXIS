# THE BASEMENT V1 | Authoritative Gameplay Specification

This document restores §§7–18 of the approved NEXIS / The Basement V1 specification. It is a complete replacement for the truncated gameplay specification, including §§7–8 already received. It does not replace the earlier integration and visual requirements. Keep the existing implementation and audit it against this document; do not redo completed, verified work. Record progress and test results separately. All numerical targets below are initial design parameters, not measured gameplay balance results.

## §7. Magazine system

Six weapons use independent automatic magazine state machines: READY, FIRING, RELOADING, READY.

Each weapon tracks capacity, current ammunition, firing interval/cooldown, reload duration/remaining time, current magazine number, current shot index, and temporary weapon-specific state.

- Auto-aim and auto-fire; reload immediately after the last successful shot. Infinite reserve ammunition; no manual or partial reload.
- Consume ammunition only for a successful firing event with a valid target.
- Reloading weapons cannot fire. Each weapon reloads independently. Never force synchronisation.
- Freeze timers during pause, level-up and all frozen reward/game states.
- Reload effects trigger exactly once per completed magazine; pausing/resuming must not duplicate them.
- Newly acquired weapons start full; upgrades preserve current ammunition and must not refill it.
- No double-counting firing cooldown after the final shot; refill only at reload completion.
- Keep ammunition and timers finite and valid. No new mandatory controls.
- Monolith has a dedicated charge period in addition to reload.

## §8. Arsenal

Retain original internal IDs; display original The Basement names.

| Original ID | Name | Category |
|---|---|---|
| bolt | R-03 Interval | Magazine |
| scatter | S-06 Counterweight | Magazine |
| beam | L-01 Monolith | Magazine |
| lightning | E-08 Parallel | Magazine |
| glaive | V-12 Recursion | Magazine |
| mines | M-09 Deferred | Magazine |
| orbit | D-02 Sentinel | Equipment |
| aura | F-01 Cortex | Equipment |
| nova | P-04 Discharge | Equipment |

### Level 1 starting statistics

| Weapon | Capacity | Fire interval | Reload | Damage budget |
|---|---:|---:|---:|---|
| Interval | 12 | 0.50s | 1.20s | 14 per round |
| Counterweight | 4 | 0.98s | 1.50s | 6 pellets × 9 per shot |
| Monolith | 1 | 1.05s charge | 1.50s | 25 per beam hit |
| Parallel | 8 | 0.30s | 1.00s | 56 direct + 18 discharge per magazine |
| Recursion | 6 | 0.60s | 1.10s | 6 per projectile per travel phase |
| Deferred | 3 | 0.65s | 1.30s | 14 per payload explosion |

These are Level 1 values, not static endgame values. Preserve original progression as described in §11.

## §9. Weapon mechanics

### R-03 INTERVAL

Adaptive rifle, reliable general-purpose damage.

**Standard:** First nine rounds target the nearest valid enemy; final three prioritise the highest-health valid enemy in range and penetrate one extra enemy. Fall back to ordinary targeting if necessary. Durable-target prioritisation can leave nearby lesser enemies alive.

**Evolution:** Final rounds gain additional damage based on distinct enemies hit in that magazine, capped at 20%. Reset the counter each new magazine.

**Ascension:** Final-round overkill may transfer to one nearby valid enemy. Transfer only actual remaining overkill damage; no recursive transfers.

### S-06 COUNTERWEIGHT

Close-range repulsion scattergun.

**Standard:** Six pellets at level 1. First three shots apply modest outward knockback. Final shot pulls nearby enemies hit by this magazine towards the centre of the projectile cone. No pull on unhit enemies. Preserve original Scatter range and general cone characteristics. Reduced effectiveness at range.

**Evolution:** Enemies displaced into another enemy can generate collision damage equal to 25% of the current pellet damage. At most one collision damage event per affected enemy per shot.

**Ascension:** Collision effect can propagate to one adjacent enemy at 50% of the original collision effect. Secondary effects cannot propagate again.

Elites and bosses receive substantially reduced displacement.

### L-01 MONOLITH

Linear accelerator with deliberate piercing damage.

**Standard:** Single-round magazine. Charge for 1.05s, fire, reload for 1.50s; total base cycle 2.55s. Reuse Beam collision architecture. Movement during reload increases next beam range by a maximum of 20%; no direct damage bonus. Long period between shots is its weakness.

**Evolution:** Beam leaves a trace for 0.75s. Crossing enemies receive 25% of normal beam damage, once per enemy per trace.

**Ascension:** Most recent trace reactivates once upon the next reload completion, for 50% of normal trace damage. No recursive traces or reactivation chains.

### E-08 PARALLEL

Conductive weapon for distributed group damage.

**Standard:** Eight rounds at seven damage each at level 1. Hit enemies receive conductive marks. At most eight unique marks per magazine, non-stacking. At reload start, connect nearby marked enemies and distribute a total discharge budget of 18 across eligible recipients, not 18 to each target. Single remaining marked enemy receives 50% discharge efficiency. Clear marks after discharge.

**Evolution:** Unmarked enemies crossing active connections can receive damage within the same discharge budget; one discharge hit per enemy per magazine.

**Ascension:** If a marked enemy dies before discharge, transfer its mark to one nearby unmarked enemy. Each mark can transfer once. Preserve original mark limit.

### V-12 RECURSION

Position-dependent returning projectile system.

**Standard:** Six persistent projectiles per magazine. Damage during outward travel. Reload start recalls surviving projectiles to the moving player. They damage on return. One hit per enemy per projectile per travel phase; separate outward and return hit records. Preserve projectile collision checks and limits. Expired projectiles cannot return.

**Evolution:** Each successful recovery reduces remaining reload duration by 0.04s; total reduction capped at 25% of normal reload duration.

**Ascension:** Successful recoveries add 10% corresponding projectile damage per recovery to the next magazine, capped at 30%. Reset after the next magazine; no permanent or exponential accumulation.

### M-09 DEFERRED

Delayed area-damage launcher.

**Standard:** Three payloads per magazine. Payloads attach to successfully hit enemies. Reload start detonates active payloads from that magazine. Base damage 14 per explosion. Starting radius references original Mines. Each payload detonates once.

**Evolution:** If a carrier dies before detonation, drop the payload at its last position; it remains eligible for the scheduled detonation.

**Ascension:** Where payload explosions overlap, allow one additional intersection explosion per magazine, dealing 25% of normal payload damage. No further recursive explosions.

No unlimited payload stacking between magazines.

## §10. Defensive equipment

No magazines. Independent cooldowns, not triggered automatically by other weapons' reloads.

### D-02 SENTINEL (Blades)

**Standard:** Autonomous devices orbit player, providing close-range defensive damage. Preserve original orbit progression and collision characteristics.

**Evolution:** One device periodically intercepts a nearby hostile and returns.

**Ascension:** Returning devices may strike one additional target along their return path.

Never grant permanent immunity or unlimited crowd control.

### F-01 CORTEX (Aura)

**Standard:** Local damage field. Preserve original damage tick and radius progression.

**Evolution:** Bound movement slowdown within the field.

**Ascension:** Slow persists briefly upon leaving the field.

No slowdown stacking into complete immobilisation.

### P-04 DISCHARGE (Nova)

**Standard:** Radial energy pulses using existing Nova projectile architecture.

**Evolution:** Secondary reduced-damage pulse.

**Ascension:** Expand pulse coverage within the evolved damage budget.

## §11. Progression and scaling

| Tier | Acquisition | Purpose |
|---|---|---|
| Standard | Starting weapon | Base mechanical identity |
| Modified | Ordinary level-up | Statistical progression |
| Specialized | Supply Drop | Evolution, an additional rule |
| Prototype | Prototype Cache | Ascension, extension of that rule |

Preserve original weapon level limits, passive-pair requirements, Evolution/Ascension gates, statistical progression, and permanent progression.

Use the corresponding original weapon's damage and cooldown progression as a reference damage budget at every level and tier; distribute it over the new magazine cycle. Account for projectile counts, multipliers, and special effects. Avoid applying original and new Evolution bonuses twice. Apply fire-rate modifiers consistently; treat reload modifiers separately with bounded minimum durations. Ensure upgrades still provide meaningful improvements.

Keep magazine capacities fixed initially unless existing progression explicitly supports a validated capacity upgrade. Monolith remains a one-round charge weapon. Do not flatten late-game progression, grant free reloads on upgrade, or allow permanent exponential damage accumulation. Do not replace mechanical Evolution with simple damage multipliers.

## §12. Supply Drop evolution

Convert the existing chest/reward pipeline; do not create a second reward economy. Evolution and Ascension require physical collection of caches, not automatic ordinary level-up grants.

### Supply Drop

- Represents an existing Evolution-capable reward opportunity. Do not add reward events just for this visual change.
- Distinct industrial supply container with unobtrusive off-screen direction indicator.
- Reachable placement, preferably requiring about one to two seconds of unobstructed travel when repositioning boss rewards. Never inside terrain, directly atop player, or within an enemy contact radius. Fallback: original safe chest position or nearest valid location.
- Collect by contact, no button. Freeze gameplay during reward selection. Consume once.
- Evaluate original Evolution eligibility; present eligible Evolutions; if multiple qualify allow selection; grant exactly one choice.
- If none qualifies, offer valid ordinary rewards. Do not waste a cache or bypass gates.
- Preserve original reward quality and economy.

### Prototype Cache

Distinct visual for an existing Ascension-capable opportunity. Preserve original Ascension eligibility including completed Evolution; offer valid eligible Ascensions. If none qualifies, retain a valid lower-tier reward. Do not inflate rewards or accelerate the original economy.

## §13. Enemies

Original geometric machine silhouettes, recognisable independently of colour. Preserve roster size and existing internal IDs.

| Display name | Existing archetype | Base HP |
|---|---|---:|
| Scout | Chaser | 12 |
| Bulwark | Tank | 60 effective HP |
| Marksman | Spitter | 26 |
| Interceptor | Dasher | 20 |
| Carrier | Splitter | 34 |
| Mortar | Artillery | 90 |
| Striker | Bomber | 18 |
| Custodian | Elite | 520 |

Retain original base movement speeds, contact damage, XP rewards, time-based scaling, introduction schedule, spawning and population limits unless measured regression warrants a small documented change. Do not increase intelligence, HP, spawn rate and damage simultaneously.

- **Scout:** Ordinary pursuit, inexpensive simulation, early population pressure.
- **Bulwark:** 42 body HP + 18 non-regenerating shield HP = 60 frontal EHP. Shield covers frontal 120-degree arc, side/rear hits outside arc bypass. Overflow enters body HP. Existing scaling applies proportionally. Show shield direction visibly.
- **Marksman:** Preserve ranged projectile behaviour and pacing, show readable preparation state. No unavoidable instant attacks.
- **Interceptor:** Preserve dashing, telegraph direction, no continuous retargeting after commitment. Preserve aggression budget.
- **Carrier:** Preserve original splitting mechanic and offspring count.
- **Mortar:** Preserve artillery frequency, show clear ground warning before impact.
- **Striker:** Preserve bomber behaviour and visible warning. Prevent duplicate detonation/contact damage.
- **Custodian:** Preserve elite stats and spawn opportunities. Alternate readable defensive/offensive states. Compensate any added damage reduction within the original effective-health budget.

No enemy reads or exploits the player's ammunition state. Pressure during reload arises naturally. Avoid expensive pathfinding and excessive AI work.

## §14. Bosses

Retain five stages, spawn schedule, HP scaling, reward opportunities and general difficulty curve. Original industrial machine silhouettes and display names:

1. REGISTRAR
2. MULTIPLEX
3. FOUNDRY
4. PRISM
5. NULL

Preserve existing functional patterns: charge, projectile burst, spiral attack, summoning. Improve telegraphs, not attack count.

Strong displacement resistance, bounded slowdown, no immobilisation or recursive effects, readable damage windows. No arbitrary immunity or inflated HP to compensate for broken weapons.

Use the original boss reward pipeline for eligible Supply Drops and Prototype Caches.

## §15. Emergent buildcrafting

Shared mechanics should naturally enable:

- Counterweight + Deferred: groups enemies carrying payloads.
- Counterweight + Parallel: improves connections between conductive targets.
- Recursion + Cortex: slows enemies to improve returning intersections.
- Monolith + Counterweight: positional opportunities for linear penetration.
- Interval + Sentinel: defensive coverage during reload downtime.

No hardcoded combination damage bonuses, named synergy sets, or synergy notifications.

## §16. Gameplay HUD

Display health, survival time, level, XP progress, kills, equipped weapons, current ammunition, and independent reload progress.

Use compact segments for small magazines, numeric counts if capacity is impractical to render. Jade for remaining rounds, muted neutrals for spent rounds, amber for reload. Use cooldown indicators for equipment, not fictitious ammunition. Keep the playfield clear, responsive and touch-friendly; no horizontal scrolling.

Use actual NEXIS fonts, design tokens, theme, backgrounds, cards and responsive conventions. Do not invent unrelated visual systems.

## §17. Persistence

Dedicated versioned localStorage namespace for The Basement. Keep all gameplay client-side.

- Preserve compatible upstream progression, legitimate currency and supported unlocks.
- Retain original internal IDs where practical.
- Validate and safely migrate supported original SWARM save formats.
- Fallback safely on invalid saves.
- Prevent duplicate migration or repeated-load rewards.
- Never overwrite or access unrelated localStorage entries, account data, authentication tokens or examination information.
- Save only legitimate completed progression.
- Temporary projectiles and active-run reload state need not persist between runs unless original gameplay supports them.

No database, new APIs or backend gameplay services.

## §18. Mathematical balance

Magazine cycle duration = (capacity - 1) × firing interval + reload duration.
Nominal sustained DPS = total magazine damage budget / cycle duration.
Monolith includes both reload and dedicated charge.

| Weapon | Original nominal DPS | Modified nominal DPS |
|---|---:|---:|
| Interval | 25.09 | 25.07 |
| Counterweight | 46.55 | 48.65 |
| Monolith | 9.80 | 9.80 |
| Parallel | 24.30 | 23.87 |
| Recursion | 8.78 | 8.78 per travel phase |
| Deferred | 16.22 | 16.15 |

These are theoretical damage-event values, not effective DPS. AoE, piercing, shotgun spread, actual hit rate, overkill, enemy density, delay, additional effect damage and projectile return paths require empirical measurement. Compare equivalent travel phases for Recursion. Measure collisions for Counterweight, groups and single targets for Parallel, and early survival for Deferred.

Aim for approximately ±5% nominal base damage-budget deviation. Budget special effects into intended progression. Prioritise measured gameplay quality over mathematical equivalence. Document adjustments rather than hiding broken mechanics with stat inflation.

## Mandatory verification

Use the upstream SWARM balance simulation harness where available. Compare the original and mod using equivalent random seeds, starting progression, starting weapons, player movement, upgrade selection and simulation duration. Target at least 30 reproducible seeds per available starting weapon per version where the harness permits.

Measure survival time, early-game survivability, time to level milestones, effective kills, per-weapon damage, damage received, enemy density, boss time and elimination rate, completion rate, reload downtime, XP and rewards, and performance. Include both low-progression and upgraded builds.

Initial acceptance targets: median survival within approximately ±10% of baseline, level milestone timing within ±10%, boss elimination duration within ±15%, and no material deterioration in completion rate. No opening-phase unusable starting weapon, universal best weapon, permanent crowd control, or infinite damage loops.

If harness adaptation is necessary, modify only relevant test inputs/observation hooks; do not change simulation strategy to artificially improve results. If the harness is unavailable or incompatible, report the limitation and provide reproducible alternative tests. Never claim simulations passed if not run.

Verify:
- Correct ammunition consumption, intervals, reloads, independent states, pause/resume and upgrades.
- Correct targeting, final-shot effects, returning projectiles, marks, payloads, effect caps, damage attribution and statistics.
- Enemy telegraphs, shields/overflow, contact damage, offspring counts, boss restrictions.
- Reachable cache positions, single-use collection, eligible Evolution/Ascension, valid fallback rewards.
- Hidden route navigation, desktop/mobile/touch, audio controls, save persistence, no processing after exit, no unrelated NEXIS regressions.
- Relevant repository type checks, lint, tests and production build.

## Resume and scope

Use this document as the gameplay source of truth. Read it directly from disk after any context compaction. Keep a separate implementation-status document with completed phases, remaining tasks, test results and unresolved issues.

Resume the last verified phase. Preserve existing working integration, visual reskin, game engine, object pools, spatial partitioning, entity caps, and controls. Continue in order: magazine foundation, arsenal, enemies, supply drops, balance and regression testing. Do not refactor unrelated NEXIS features, add dependencies, databases, APIs, formal Arcade subsystem, telemetry, multiplayer, inventory, extraction, manual aiming or heat management.

Retain the upstream MIT licence and attribution. Use original designs, not Marathon assets. Record upstream revision, modified files, final statistics, measured results, changes from this spec and known limitations. For a genuine unresolved design conflict, report it rather than silently redesigning gameplay. Do not push or deploy unverified changes.
