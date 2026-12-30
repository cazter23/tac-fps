# Dev Log

Newest first. Keep only the last few sessions here (older history lives in `git log`).

Format:
```
## YYYY-MM-DD — <agent / model>
- Did: ...
- Next: ...
- Half-finished / watch out: ...
- Shared files touched (config/contracts): ...
```

---

## 2026-12-30 — TypeScript migration Phase 1 (Gemini Neon) — branch `main`
- Did:
  1. Added `typescript@7.1.2`, `@types/three@0.169.0`, `@types/node` and `tsconfig.json`
     (`strict`, `noEmit`, `allowJs`, `allowImportingTsExtensions`, `erasableSyntaxOnly`,
     `verbatimModuleSyntax`), plus `npm run typecheck`.
  2. Authored canonical shared contracts in `src/types/` (`common`, `world`, `mission`,
     `progression`, `ui`, `events`, `index`).
  3. Migrated leaf foundational modules to TS: `src/game/events.ts`, `src/core/{math,loop,input}.ts`,
     `src/sound/soundModel.ts`, `src/assets/models.ts`, updating all 38 callers/tests.
  4. Updated `tests/gameEvents.test.js` and `tests/uiImports.test.js` to accept `.ts` modules.
- Verified: `npm run typecheck` (0 errors), `npm run test:full` (425/425 pass), `npm run build` passes.
- Next: Phase 2 module-by-module TS migration (config → logic/world waves → game/ui/main), then Phase 3 strict audit and deleting `docs/CONTRACTS.md`.
- Shared files touched: `package.json`, `tsconfig.json`, `src/types/*`, `src/game/events.ts`, `docs/DEVLOG.md`.

## 2026-11-22 — 006 detection and alert fixes, rebuilt on main (Claude Code / Opus 5.5) — branch `detection-alert-fixes`
- Did: rebuilt task 006 fresh on main (owner's choice over merging the old `detection-fixes`
  branch, which was used as reference only and is NOT merged; it can be deleted later).
  1. `a99b72a` H1 (fix-bug, reproduced first): noise after damage via new `shot-resolved`; a heard
     unsuppressed shot starts a 1.5 s call-in (`callin-*` events), and only a completed call raises Alarm.
  2. `5dcf8cd` A round landing within 3 m, or an ally dropping in view, turns guards to the shooter.
  3. `cb6500e` Gunshots carry 60 m (beyond 35 m sight); suppressed stay 5 m.
  4. `117cd86` Response by distance (`enemies.compoundResponse`): Suspicious sends only guards within
     15 m to spread-out spots; Alarm sends the 2 nearest to hunt last-known (goes cold after 12 s)
     and the rest to hold around the objective, reinforcements hunt. Guards return to their post
     (new `return` state). Nobody goes deaf. A guard turning to a sound is no longer reset by each
     new one (the freeze the trial merge found).
  5. `8783306` Crouch-walk footsteps 0.65 of walk; footsteps carry `pace`; the escort follows the
     player's measured pace.
  6. `bb09480` Guard bullets hit any civilian: `collateralCivilians` on stats, DebriefResult, debrief.
  7. `2c0fd3d` R4: `config.stealth` in the index, injected into `createAlertSystem`.
  8. `0d4ee3b` Handler radio lines (mission data `handlerRadio`), warning 5 s before reinforcements.
  9. `ebb3863` Death recap on the result screen (repeats the handler's warning for reinforcements).
  10. `cd7cbf8`, `b6a0582` Readability: rifle across the guard's chest, pale civilians, hands up when cowering.
  11. `8f0ef19` Bug fix (existed since 004, reproduced on plain main): a crowd of guards jammed at
      Nightingale's east stairhead waiting on a side door they stood in the swing of. Plus
      Nightingale multi-floor sims for Alarm holders and reinforcements under fire.
- Try it: `npm run dev`, open `/?mission=nightingale&insertion=front` (or `/src/ui/index.html?preview`
  and deploy Nightingale). Debug: F4 god mode, F3 readout, F2/F7 spawn guard (unaware/hostile),
  F6 clear guards, F8 next map anchor, R restart.
  Route: slip into the yard and shoot the yard guard from behind with no one else near: no Alarm.
  Then shoot one near a second guard and watch the 1.5 s before Alarm (drop him first to stop it).
  Crouch-walk past a guard's back. After Alarm, wait for the handler's front-gate warning,
  then reinforcements walking in; die to one and read the recap.
  Watch for: Did any death feel like it came from nowhere? Could you tell guards from civilians
  at a glance at night? Did the 1.5 s call-in feel fair and readable? Did the yard feel alive,
  not frozen, after a noise? Knobs: `enemies.guard.hearing.callinSeconds`, `audio.loudness.gunshot`,
  `enemies.compoundResponse.suspiciousRadius`/`alarmResponders`, `stealth.reinforcementWarningLeadSeconds`.
- Next: owner playtest of the above; then task 003 (awareness meter) can use `compoundAlerted`
  and the call-in events.
- Half-finished / watch out: the call-in is a timer only (no radio animation or bark yet), and
  "breaking it off" is only killing him. Nobody calls in on *seeing* the player yet. A guard who
  engages alone with no one in earshot never raises Alarm. The readability check was done by
  screenshot in the browser pane, not by the owner. Guards still use debug state colours.
- Decisions I made: (a) A door kick (25 m) is now quieter than an unsuppressed shot (60 m); the
  old order had kick > shot. (b) At Alarm, nobody leaves his role for a sound: the player's
  noise refreshes last-known, allies' noise is ignored; allies' doors and footsteps are ignored
  at every level. (c) A call-in's heard position doesn't override a fresher sighting. (d) Hostage
  deaths from guard fire also count as collateral (executions don't). (e) The recap quotes the
  handler's warning line rather than naming a site. (f) Civilians are now pale stone, guards
  stay dark slate. (g) Alarm holders guard the first required non-extract objective target,
  falling back to the hostage.
- Shared files touched: `src/config/{enemies,audio,stealth,render,index}.js`, mission data
  (`graybox-dev.js`, `contracts.js`), `docs/CONTRACTS.md` (shot-resolved, call-ins live,
  alert-cause-updated, consequence-warning, handler-radio, entity-died source, collateral,
  crouch-walk pace, handlerRadio), `docs/design/stealth.md`, `progression-and-economy.md`, task index.

## 2026-11-22 — 015 test speed (Claude Code / Sonnet 5.5) — branch `test-speed`
- Did: (1) `npm test` and `npm run test:full` pass `--test-concurrency=2`. (2) Heavy sims
  (`floorsAi`, `liveMission`, `nightingaleMission`) moved to `tests/slow/`; `npm test` is the
  fast tier (384 tests, ~5 s), `test:full` runs all 410 (~7 s).
  (3) Testing rules aligned across CLAUDE.md, AGENTS.md and skills; Codex lane split removed.
- Try it: `npm test`, then `npm run test:full`.
- Shared files touched: CLAUDE.md, AGENTS.md, package.json scripts, docs, skills. No config or contracts.
