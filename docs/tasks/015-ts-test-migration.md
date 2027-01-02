# 015 — Track A: TypeScript Migration Spec (Tests, Helpers, Vite Config & Strict Check)

**Status:** Ready (Spec only — do not execute until invoked via `/swarm`).
**Scope:** Track A only — migrate the remaining **78 JS files** (`vite.config.js`, 2 test helpers, 75 test files) to strict erasable TypeScript, extend `tsconfig.json` and `npm run typecheck` to cover them, update scripts/docs/skills, and preserve exact test parity (**514 / 514** passing).
**Baseline:** `main` at `7f9973d` (`src/` is already 148/148 `.ts` with 0 typecheck errors and 0 `any`/`@ts-` escape hatches).

---

## 1. Scope & Explicit Non-Goals

### In Scope (78 existing `.js` files + 1 new helper + config/docs)
1. **Build config (1 file):** `vite.config.js` → `vite.config.ts` (typed via `defineConfig` from `vite`).
2. **Test helpers (2 migrated + 1 new):**
   - `tests/helpers/headlessGame.js` → `tests/helpers/headlessGame.ts`
   - `tests/helpers/mapGraph.js` → `tests/helpers/mapGraph.ts`
   - `tests/helpers/typing.ts` (new): minimal typed `asInvalid<T>()` and `stubGlobal()` utilities.
3. **Test suite (75 files, 10,505 LOC):**
   - 72 fast-tier tests: `tests/*.test.js` → `tests/*.test.ts`
   - 3 slow-tier tests: `tests/slow/*.test.js` → `tests/slow/*.test.ts`
4. **Tooling, CI & Docs:**
   - `tsconfig.json`: expand `"include"` to `["src/**/*.ts", "tests/**/*.ts", "vite.config.ts"]` (keep all existing strict flags; keep `"noUncheckedIndexedAccess": false`).
   - `package.json`: update `test` and `test:full` globs from `*.test.js` → `*.test.ts` and cap concurrency to `--test-concurrency=1`.
   - Update stale `.js` path references in `AGENTS.md`, `CLAUDE.md`, `docs/ARCHITECTURE.md`, and `.claude/skills/session-handoff/SKILL.md`.

### Out of Scope (Explicit Non-Goals)
- **No Track B (`noUncheckedIndexedAccess: true` in `src/`):** Explicitly excluded (would touch 202 sites in hot-path `src/world/collision.ts`, `navHeap.ts`, `navGrid.ts`, etc.).
- **No gameplay, runtime, or assertion changes:** Zero deleted tests, zero skipped tests, zero loosened assertions.
- **No opportunistic `src/` refactors:** `src/` remains untouched unless a test exposes a genuine type bug in `src/types/` (handled strictly in Stage 2 by the Coordinator and flagged in the commit message per `AGENTS.md`).

---

## 2. Hard Resource, Sequential Verification & Anti-Stall Rules

Target host capacity: **20 CPU threads, 15 GiB RAM (~7.6 GiB available), 7.7 GiB swap**, local Node `v26.15.1`, CI Node `22`.

### Rule 1 — Strictly Sequential Verification (`typecheck` → `build` → `test`, Max Test Workers = 1)
- **Max concurrent verification runners across the entire swarm: `1`.** Only the **Coordinator** (or the single Stage 3 Verifier after all editors are idle) may run `typecheck`, `build`, or `test`.
- **Conversion workers (`shard-a` through `shard-f`) MUST NEVER run `tsc`, `npm run typecheck`, `vite build`, `npm run build`, `node --test`, `npm test`, or `npm run test:full`.** They perform pure file conversion, `git mv`, and lightweight text/grep self-checks only.
- **Strict serial command order:** Whenever a verification gate runs, execute one step at a time with `&&` (never backgrounded, never parallel tool calls):
  1. `npm run typecheck` — must exit `0` before build starts.
  2. `npm run build` — must exit `0` before tests start.
  3. `node --test --test-concurrency=1 <targets>` — **max test worker concurrency is `1` (`--test-concurrency=1`)**, never `2+`.
- If step 1 fails, **stop** (do not run build or test). If step 2 fails, **stop** (do not run test).

### Rule 2 — PC Safety (RAM & Workspace Caps)
- **Max active conversion workers in parallel: `3`** (6 shards run as **Wave 1 = 3 workers**, merge + verify, then **Wave 2 = 3 workers**, merge + verify).
- **Workspace mode:** `workspace: "share"` for conversion workers (reuses repo storage; **never** run `npm ci` or `npm install` inside workers).
- **No dev/preview servers or file watchers** started anywhere in the swarm.
- **Clean up processes:** Confirm no lingering `node`, `tsc`, or `vite` child processes remain before finishing.

### Rule 3 — Anti-Stall Protocol
- **Disjoint file ownership:** Every file belongs to exactly one owner (see Section 6). No two workers ever touch the same file.
- **Bounded shard size:** Every shard is 1,500–1,954 LOC (10–16 files) so each finishes in one clean pass without context exhaustion.
- **Hard 2-attempt fix cap:** If a single file fails typecheck/test twice across fix rounds, or requires a `src/` type change, the worker stops editing that file and hands the exact diagnostic to the Coordinator. The Coordinator resolves stubborn files or `src/types/` contract mismatches directly.
- **No silent spinning:** Workers report completion or blockers explicitly on the swarm board; if a worker goes silent or hits quota, use `swarm action:"model"` to switch models or reassign the remaining files rather than waiting indefinitely.
- **Git safety:** All work happens on a dedicated task branch (e.g. `chore/ts-test-migration`). Never commit directly to `main`, never force-push, never run destructive `git reset --hard` on shared branches.

---

## 3. TypeScript & Test-Typing Contract (Zero-Slop Policy)

Every migrated file must pass `tsc --noEmit` under the exact strict flags in `tsconfig.json`:
- `strict: true`, `allowJs: false`, `erasableSyntaxOnly: true`, `verbatimModuleSyntax: true`, `allowImportingTsExtensions: true`
- `noUnusedLocals: true`, `noUnusedParameters: true`, `noImplicitReturns: true`, `noFallthroughCasesInSwitch: true`
- `noUncheckedIndexedAccess: false` (preserved)

### Mandatory Coding Rules
1. **Preserve Git history:** Rename every `.js` file with `git mv <file>.js <file>.ts` before editing.
2. **Node 22 native erasable TS compatibility:**
   - No `enum`, no `namespace`, no class parameter properties (`constructor(public x: number)`).
   - Relative imports MUST keep explicit `.ts` extensions (`./helpers/headlessGame.ts`, `../src/...ts`).
   - Type-only imports MUST use `import type { ... } from '...'` (`verbatimModuleSyntax: true`).
   - Never use `import * as` for types only without `import type`.
3. **Zero escape hatches:**
   - **BANNED:** `: any`, `as any`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`, `// eslint-disable`.
   - **Negative/malformed-input tests** (e.g. `validateMap`, `validateMission`, `auditValidatorsInjection`, `profileVersion`, `edgeCases`, `loadoutRules`): use `asInvalid<TargetType>(payload)` from `./helpers/typing.ts` — never `as any`.
   - **Global DOM/window/storage stubs** (e.g. `auditBrowserUiAudio`, `settingsUi`, `audioPlayer`, `auditViewsLoadout`): use `stubGlobal(t, 'document', mockDoc)` from `./helpers/typing.ts` instead of `globalThis.document = ...` / `delete globalThis.document` (which fails strict DOM lib typing).
   - **Mock objects** (Three.js stubs, `AudioContext`, `MockElement`, partial `Game` / `Assets` stubs in `auditGpuDisposal`, `auditBrowserUiAudio`, `audioPlayer`): define local typed mock classes/interfaces (`interface Disposable { dispose(): void }`, `class MockElement { ... }`, `Pick<...>` / narrow adapter cast `mock as unknown as ExpectedParam` only at the call boundary where a full browser `Document`/`HTMLElement`/`AudioContext` is impossible in Node).
4. **Prevent literal widening in test fixtures:** Annotate fixture builders with their real `src/types/` return types (e.g., `function baseMission(): MissionDef`, `const kind: 'enemy' | 'civilian'`) rather than widening string unions to `string`.
5. **Typed collections & callbacks:** Annotate empty arrays/sets/maps explicitly (`const deaths: EventMap['entity-died'][] = []`, `const emitted = new Set<string>()`).
6. **Stale `.js` comments:** Update obvious inline comment references to moved test files (e.g. `floorsAi.test.js` → `floorsAi.test.ts`, `config/enemies.js` → `config/enemies.ts`) where touched, without altering test names or assertion messages.
7. **`src/` boundary rule:** Workers NEVER edit `src/**`. If strict typing reveals an actual bug or missing exported type in `src/types/` or `src/`, record `{ file, line, symbol, reason }` in the worker completion report for Coordinator resolution in Stage 2.

---

## 4. Model Tiers, Effort & Swarm Roles

> When starting `/swarm`, run `swarm action:"models"` first to resolve exact available model IDs on this machine, then map them to the tiers below.

| Role | Count | Tier & Effort | Workspace | Permitted Commands | Responsibilities |
| --- | --- | --- | --- | --- | --- |
| **Coordinator** | 1 | **Top tier (High)** | Coordinator working copy | `git`, `npm run typecheck`, `npm run build`, `node --test --test-concurrency=1` | Stage 0 foundation, wave dispatch, branch merges, sequential verification gates, any `src/types/` fixes, Stage 2 cleanup, final integration. |
| **Standard Conversion Workers** (`shard-a`..`shard-e`) | 3 max active | **Mid / fast coding tier (Medium)** | `share` | `git mv`, `git status`, `git diff`, `git commit`, `grep` ONLY (**NO `tsc`/`build`/`test`**) | Mechanical `.js` → `.ts` conversion + strict typing for assigned disjoint shard. |
| **Complex Mock Conversion Worker** (`shard-f-ui-audio-gpu`) | 1 (in Wave 2) | **Top tier (Medium–High)** | `share` | `git mv`, `git status`, `git diff`, `git commit`, `grep` ONLY (**NO `tsc`/`build`/`test`**) | DOM, WebAudio, `globalThis`, Three.js disposal, and UI view mocks without `any` or broken mocks. |
| **Independent Verifier** (`verifier`) | 1 (Stage 3 only, after all editors idle) | **Mid–High tier (Medium–High)** | `inherit` (read-only audit + final sequential gate) | Read-only audits + single sequential `typecheck` → `build` → `test:full` (`--test-concurrency=1`) | Audits diff for banned patterns, test count parity (`514/514`), leftover `.js`, Node 22 erasable syntax, clean `src/` diff. |
| **Swarm Monitor** *(optional)* | 1 | **Lightest / fast tier** | `inherit` | Board inspection only | Nudges stalled workers if a wave idles unexpectedly (only if enabled). |

---

## 5. Sequential vs. Parallel Execution Plan (DAG)

```
[Stage 0: Coordinator — SEQUENTIAL]
  Branch off main -> Convert helpers + vite.config.ts + add typing.ts + temp .js shims + tsconfig.json
  Gate 0 (sequential): npm run typecheck && npm run build && node --test --test-concurrency=1 tests/smoke.test.js
        │
        ▼
[Wave 1: 3 PARALLEL EDIT-ONLY WORKERS]
  ├── shard-a-core        (13 files, 1,827 LOC)  [share, NO tsc/build/test]
  ├── shard-b-ai          (10 files, 1,705 LOC)  [share, NO tsc/build/test]
  └── shard-c-nav-world   (11 files, 1,919 LOC)  [share, NO tsc/build/test]
        │
        ▼
[Gate 1: Coordinator — SEQUENTIAL]
  Merge shard-a, shard-b, shard-c -> kill Wave 1 workers once merged
  Run strictly sequentially:
    1. npm run typecheck
    2. npm run build
    3. node --test --test-concurrency=1 <34 migrated Wave 1 .test.ts files>
  (If errors: dispatch targeted edit-only fix to owning shard or fix directly; max 2 rounds)
        │
        ▼
[Wave 2: 3 PARALLEL EDIT-ONLY WORKERS]
  ├── shard-d-mission-events (16 files, 1,954 LOC) [share, NO tsc/build/test]
  ├── shard-e-progression    (15 files, 1,597 LOC) [share, NO tsc/build/test]
  └── shard-f-ui-audio-gpu   (10 files, 1,503 LOC) [share, NO tsc/build/test, High tier]
        │
        ▼
[Gate 2: Coordinator — SEQUENTIAL]
  Merge shard-d, shard-e, shard-f -> kill Wave 2 workers once merged
  Apply any logged src/types/ fixes in one flagged commit (if any)
  Run strictly sequentially:
    1. npm run typecheck
    2. npm run build
    3. node --test --test-concurrency=1 <41 migrated Wave 2 .test.ts files>
        │
        ▼
[Stage 2: Coordinator Cleanup — SEQUENTIAL]
  1. Delete temporary shims: tests/helpers/headlessGame.js & tests/helpers/mapGraph.js
  2. Update package.json:
       "test": "node --test --test-concurrency=1 tests/*.test.ts"
       "test:full": "node --test --test-concurrency=1 tests/*.test.ts tests/slow/*.test.ts"
  3. Update doc/skill references (AGENTS.md, CLAUDE.md, docs/ARCHITECTURE.md, .claude/skills/session-handoff/SKILL.md)
  4. Verify zero .js/.mjs files remain outside node_modules/dist
        │
        ▼
[Stage 3: Independent Verifier — SEQUENTIAL FINAL GATE]
  1. Audit diff (banned tokens, src/ diff, git renames, Node 22 erasable syntax)
  2. Run strictly sequentially (one after another, max test concurrency 1):
       npm run typecheck
       npm run build
       npm run test:full
  3. Confirm exact 514 / 514 passing, 0 skipped, 0 failed
        │
        ▼
[Integrate into main — SEQUENTIAL]
  Integrate via .claude/skills/integrate-branch workflow, confirm clean working tree.
```

### Stage 0 Foundation Details (Why the Temp Shims Matter)
In Stage 0, the Coordinator:
1. Creates branch `chore/ts-test-migration` from clean `main` (`7f9973d`).
2. Creates `tests/helpers/typing.ts` with:
   - `asInvalid<T>(value: unknown): T` — explicit, grep-auditable escape for negative-validation tests.
   - `stubGlobal(t: TestContext, key: PropertyKey, value: unknown): void` — safely replaces and restores `globalThis[key]` using `Object.getOwnPropertyDescriptor` / `Object.defineProperty` / `Reflect.deleteProperty` inside `t.after(...)`.
3. Converts `tests/helpers/headlessGame.js` → `tests/helpers/headlessGame.ts` (typed against `CreateGameOptions`, `Game`, `InputPort`, `MapDef`, etc. from `src/types/`) and `tests/helpers/mapGraph.js` → `tests/helpers/mapGraph.ts` (typed against `MapGraph`, `RoomDef`, `Footprint`, `PointAnchor`, etc.).
4. **Keeps temporary 1-line `.js` re-export shims** at `tests/helpers/headlessGame.js` (`export * from './headlessGame.ts';`) and `tests/helpers/mapGraph.js` (`export * from './mapGraph.ts';`) until Stage 2. This keeps unmigrated Wave 2 tests unbroken during Wave 1 while `tsconfig.json` (`allowJs: false`) ignores them.
5. Converts `vite.config.js` → `vite.config.ts` using `defineConfig` from `'vite'`.
6. Updates `tsconfig.json` `"include"` to `["src/**/*.ts", "tests/**/*.ts", "vite.config.ts"]`.
7. Runs Gate 0 sequentially (`npm run typecheck` → `npm run build` → `node --test --test-concurrency=1 tests/smoke.test.js`) and commits Stage 0 before spawning Wave 1.

---

## 6. Complete 78-File Ownership Manifest

Every `.js` file in the repository is assigned to exactly one owner below (0 omissions, 0 duplicates).

### Stage 0 — Coordinator (3 files, 121 LOC)
| Original File | Target File | LOC |
| --- | --- | ---: |
| `vite.config.js` | `vite.config.ts` | 27 |
| `tests/helpers/headlessGame.js` | `tests/helpers/headlessGame.ts` (+ temp `.js` shim until Stage 2) | 42 |
| `tests/helpers/mapGraph.js` | `tests/helpers/mapGraph.ts` (+ temp `.js` shim until Stage 2) | 52 |
| *(new)* | `tests/helpers/typing.ts` (`asInvalid`, `stubGlobal`) | ~30 |

### Wave 1 — Parallel Edit-Only Shards (34 files, 5,451 LOC)

#### `shard-a-core` (13 files, 1,827 LOC — Mid tier)
- `tests/smoke.test.js` (20)
- `tests/loop.test.js` (25)
- `tests/input.test.js` (48)
- `tests/world.test.js` (52)
- `tests/bindings.test.js` (55)
- `tests/player.test.js` (97)
- `tests/edgeCases.test.js` (101)
- `tests/weapon.test.js` (167)
- `tests/lethality.test.js` (184)
- `tests/auditPlayerWeapons.test.js` (202)
- `tests/auditGameModularSurface.test.js` (227)
- `tests/doors.test.js` (256)
- `tests/auditCollisionSpatial.test.js` (393)

#### `shard-b-ai` (10 files, 1,705 LOC — Mid tier)
- `tests/soundModel.test.js` (37)
- `tests/guardEvents.test.js` (51)
- `tests/compoundDirector.test.js` (67)
- `tests/alert.test.js` (118)
- `tests/alertConsequences.test.js` (130)
- `tests/patrol.test.js` (146)
- `tests/hearing.test.js` (250)
- `tests/auditEnemyAi.test.js` (283)
- `tests/enemies.test.js` (302)
- `tests/detectionFixes.test.js` (321)

#### `shard-c-nav-world` (11 files, 1,919 LOC — Mid tier)
- `tests/locomotion.test.js` (83)
- `tests/deriveMap.test.js` (98)
- `tests/stairLanding.test.js` (105)
- `tests/auditCiviliansNav.test.js` (134)
- `tests/hostageEscort.test.js` (137)
- `tests/nav.test.js` (143)
- `tests/civilian.test.js` (163)
- `tests/navFloors.test.js` (204)
- `tests/validateMap.test.js` (204) *(uses `asInvalid<MapGraph>()` for invalid-map cases)*
- `tests/auditNavScale.test.js` (238)
- `tests/graphWorld.test.js` (410)

### Wave 2 — Parallel Edit-Only Shards (41 files, 5,054 LOC)

#### `shard-d-mission-events` (16 files, 1,954 LOC — Mid tier)
- `tests/contentIntegrity.test.js` (51)
- `tests/loadMission.test.js` (52)
- `tests/phases.test.js` (62)
- `tests/scoring.test.js` (63)
- `tests/validateMission.test.js` (75) *(uses `asInvalid<MissionDef>()` for invalid-mission cases)*
- `tests/objectives.test.js` (77)
- `tests/gameEvents.test.js` (79) *(preserves `src/types/events.ts` line-parser test)*
- `tests/nightingale.test.js` (79)
- `tests/runStats.test.js` (94)
- `tests/checkpointCRestart.test.js` (100)
- `tests/missionDebrief.test.js` (105)
- `tests/tagging.test.js` (110)
- `tests/auditMissionLifecycle.test.js` (189)
- `tests/auditValidatorsInjection.test.js` (192) *(typed `baseMission(): MissionDef` + `asInvalid` where needed)*
- `tests/slow/floorsAi.test.js` (298)
- `tests/slow/liveMission.test.js` (328)

#### `shard-e-progression` (15 files, 1,597 LOC — Mid tier)
- `tests/perks.test.js` (36)
- `tests/deployment.test.js` (45)
- `tests/gameLoadout.test.js` (51)
- `tests/codename.test.js` (62)
- `tests/contracts.test.js` (66)
- `tests/unlocks.test.js` (68)
- `tests/deskProgression.test.js` (71)
- `tests/factions.test.js` (73)
- `tests/loadoutRules.test.js` (83) *(uses `asInvalid` where testing invalid loadouts)*
- `tests/auditEconomyProfile.test.js` (90)
- `tests/intel.test.js` (108)
- `tests/progression.test.js` (126)
- `tests/profileVersion.test.js` (164) *(uses `asInvalid` for legacy/corrupt profile payloads)*
- `tests/slow/nightingaleMission.test.js` (246)
- `tests/economy.test.js` (308)

#### `shard-f-ui-audio-gpu` (10 files, 1,503 LOC — Top tier, Medium–High effort)
- `tests/uiImports.test.js` (10)
- `tests/audioPlayer.test.js` (36) *(WebAudio mock typing)*
- `tests/ambience.test.js` (44)
- `tests/liveSettings.test.js` (57)
- `tests/settingsUi.test.js` (71) *(DOM mock + `stubGlobal`)*
- `tests/settings.test.js` (94)
- `tests/audioLogic.test.js` (112)
- `tests/auditGpuDisposal.test.js` (330) *(Three.js `Disposable` spy + typed `ViewModel` / `Assets` stubs)*
- `tests/auditBrowserUiAudio.test.js` (374) *(typed `MockElement`, `stubGlobal(t, 'document', ...)`, WebAudio fakes)*
- `tests/auditViewsLoadout.test.js` (375) *(typed DOM/view stubs + `stubGlobal`)*

### Stage 2 — Coordinator Cleanup Files
- Delete `tests/helpers/headlessGame.js` and `tests/helpers/mapGraph.js` (temp shims).
- Edit `package.json`:
  - `"test": "node --test --test-concurrency=1 tests/*.test.ts"`
  - `"test:full": "node --test --test-concurrency=1 tests/*.test.ts tests/slow/*.test.ts"`
- Edit stale `.js` doc references:
  - `AGENTS.md` (line 14: `tests/*.test.ts`)
  - `CLAUDE.md` (lines 53, 58: `tests/*.test.ts`, `tests/helpers/headlessGame.ts`)
  - `docs/ARCHITECTURE.md` (lines 55, 104, 142: `vite.config.ts`, `*.test.ts`, `helpers/headlessGame.ts`)
  - `.claude/skills/session-handoff/SKILL.md` (line 36: `tests/gameEvents.test.ts`)

---

## 7. Worker Brief Contract (Copy-Paste Template for `/swarm`)

Include these exact constraints in every conversion worker's `brief`:

> **Ownership:** You own ONLY the exact files listed in your shard manifest. Do NOT create, rename, or edit any file outside your list (and NEVER touch `src/**`, `package.json`, `tsconfig.json`, or `tests/helpers/**`).
>
> **Steps:**
> 1. For each assigned file, run `git mv <file>.js <file>.ts`.
> 2. Update helper imports from `./helpers/*.js` (or `../helpers/*.js`) to `.ts`.
> 3. Add strict erasable TypeScript annotations matching `tsconfig.json` (`strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`).
> 4. Follow the zero-slop rules: NO `: any`, NO `as any`, NO `@ts-ignore`, NO `@ts-expect-error`, NO `enum`/`namespace`/parameter properties. Use `import type` for type-only imports, `asInvalid<T>()` for intentional malformed inputs, and `stubGlobal(t, ...)` for `globalThis` overrides.
> 5. Preserve exact test count, test names, and runtime assertions.
> 6. **FORBIDDEN COMMANDS:** Do NOT run `tsc`, `npm run typecheck`, `vite build`, `npm run build`, `node --test`, `npm test`, `npm run test:full`, or `npm install`/`npm ci`. Verification is centralized and strictly sequential on the Coordinator.
> 7. Run a lightweight grep self-check on your shard files for `: any`, `as any`, `@ts-`, and leftover `.js'` imports.
> 8. Commit your shard cleanly (`chore(tests): migrate <shard-name> to TypeScript`) and report on the board:
>    - Files migrated (count)
>    - Any `asInvalid` / `stubGlobal` usages
>    - Any suspected `src/` or `src/types/` contract mismatches (file + symbol + details; do not edit `src/`)

---

## 8. Final Acceptance Gates (Stage 3 Verifier Checklist)

All 7 gates MUST pass **in exact sequential order** before integrating into `main`:

1. **Zero leftover JS files:**
   ```bash
   find src tests vite.config.* -maxdepth 3 \( -name '*.js' -o -name '*.mjs' -o -name '*.cjs' \)
   ```
   Expected: empty output (exit 0).
2. **Zero banned TS escape hatches:**
   ```bash
   grep -rnE '@ts-ignore|@ts-expect-error|@ts-nocheck|:\s*any\b|\bas\s+any\b' src/ tests/ vite.config.ts
   ```
   Expected: 0 matches (excluding prose comments like `// ... as any part ...`).
3. **Node 22 erasable-syntax audit:**
   ```bash
   grep -rnE '^\s*(export\s+)?(const\s+)?(enum|namespace)\b' src/ tests/ vite.config.ts
   ```
   Expected: 0 matches.
4. **Sequential Verification Gate (strictly 1 step at a time, max test concurrency = 1):**
   ```bash
   npm run typecheck && npm run build && npm run test:full
   ```
   Where `npm run test:full` executes `node --test --test-concurrency=1 tests/*.test.ts tests/slow/*.test.ts`.
   - `npm run typecheck`: **0 errors** (covers `src/**/*.ts`, `tests/**/*.ts`, `vite.config.ts`).
   - `npm run build`: **clean build** of all 6 HTML entries via `vite.config.ts`.
   - `npm run test:full`: **514 / 514 passing**, 0 failed, 0 skipped (exact parity with `7f9973d`).
5. **Fast-tier script check (sequential, after `test:full` finishes):**
   ```bash
   npm test
   ```
   Confirm `tests/*.test.ts` runs with `--test-concurrency=1` and passes cleanly.
6. **Diff & contract hygiene:**
   - `git diff --stat main...HEAD` shows `src/` untouched (or only explicitly flagged `src/types/` contract fixes documented in the commit message).
   - Git rename detection (`git diff --summary -M main...HEAD`) confirms history-preserving renames.
   - `AGENTS.md` / `CLAUDE.md` / `package.json` / `tsconfig.json` changes are flagged as shared-file updates in the commit message.
7. **Zero stray processes & clean tree:** No dev/preview server running; `git status` clean before integrating to `main`.
