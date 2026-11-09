# Dev Log

Newest first. Every session appends a short entry. Read the top few before starting work.

Format:
```
## YYYY-MM-DD — <agent / model>
- Did: ...
- Next: ...
- Half-finished / watch out: ...
- Shared files touched (config/contracts): ...
```

---

## 2026-11-08 — Validated missions, scoring, and persistent hub (Codex)

- Did: Merged main into the ui-logic worktree (already up to date). Added a mission
  validator and loader, three compound operations as data, and configurable scoring.
  The standalone hub uses validated missions and fake run stats, scores the run, and
  saves the award to localStorage at debrief. Tests and build passed before each commit.
- Try it: Run `npm run dev` from this worktree and open `/src/ui/index.html` on
  the Vite URL. Choose Nightfall → Configure loadout → Confirm loadout → Return to
  mission board. The clean run unlocks Cold Signal. Reload to verify the saved balance
  and tier.
- Next: Hook the live runner up to the validated mission and final objective snapshot.
  Tune scoring after playtesting.
- Watch out: All positions are placeholders and need adjusting once the real compound
  map exists. The guard archetype ID is provisional. The sample catalog has two
  missions below tier 3, while the profile requires three distinct clean clears to
  unlock tier 3. Black Current is visible but locked on a fresh profile.
- Shared files touched: CONTRACTS.md adds optional item spawns and documents Mission
  validation rules and the scoring input. DebriefResult retains its existing fields.
  Config adds the mission catalog and scoring weights, and replaces preview fixtures
  with raw demo stats and the initial loadout.

## 2026-11-08 — M4 logic and operations UI (Codex)

- Did: Implemented distance-based sound hearing, the event-driven objective tracker,
  localStorage-backed profiles, debrief awards, gear and perk purchases, and tier gates.
  Built a standalone mission board, briefing, loadout, and debrief preview with sample
  data. The 16 Node tests and production build pass. Headless Chrome verified locked
  missions, loadout limits, both debrief outcomes, credit updates, and narrow layouts.
- Try it: From the `ui-logic` worktree, run `npm run dev` and open `/src/ui/index.html`
  on the URL Vite prints. Select **Nightfall** for a successful debrief or **Cold
  Signal** for a failed one. The preview keeps changes in memory until reload.
- Next: During M2/M5 integration, publish configured loudness through sound emitters,
  feed the returned sound origins to enemy AI, activate the objective tracker and
  forward bus events from the mission runner, then apply and save each run's award.
  Use the actual mission and map data for the operations screens when available.
- Half-finished / watch out: The preview runs through fixture results. The briefing
  plots entry and extraction positions, and the loadout uses the current one-weapon
  catalog per slot. Live mission wiring and gameplay effects of gear and perks are
  integration work.
- Shared files touched: `docs/CONTRACTS.md` documents the listener input, tracker API,
  and persistence and award semantics. Existing data shapes were preserved. The
  debrief payout serves as the score for successful clears because the result has no
  separate score field. `src/config/progression.js` adds purchase prices, tier gates,
  and gadget limits. `src/config/uiPreview.js` adds isolated fixtures.
  `vite.config.js` adds the standalone preview as a separate build entry.
  `docs/DEVLOG.md` records this handoff. The existing `src/config/audio.js` radii
  were used without retuning.

## 2026-11-08 — M0 scaffold (Claude Code, Opus)
- Did: M0 done, committed on `main` (98ad513). Vite 5.4.21 + three 0.169.0 (pinned exact).
  `npm run dev` shows a blank night-sky scene (clear color 0x05070c) driven by the fixed
  60 Hz loop; `window.__game` = `{ game, scene, camera, renderer, input }`. `createGame()`
  is DOM/WebGL-free: event bus, ordered `g.systems`, `g.tick` / `g.time`. Every folder
  from ARCHITECTURE.md exists with importable stubs (all 44 non-main modules import
  cleanly in Node). `npm test` = 1 headless smoke test, green. `npm run build` clean.
- Next: **parallel lanes can start.** Claude → branch `core`, M1 gray box (ground + box
  buildings, pointer lock, walk/slow-walk/lean/crouch/vault, raycast gun with hit marks;
  fill `config/feel.js`). Codex → branch `ui-logic`: `soundModel.hearersOf`, objectives,
  progression, UI screens, with tests.
- Half-finished / watch out:
  - Stubs return `{}` / `[]` / `null`; signatures beyond `hearersOf` are not contracts yet.
  - `config/controls.js` has `kick: []` — kick key still undecided (DESIGN.md).
  - `config/audio.js` loudness values and `config/weapons.js` stats are placeholders.
  - `.gitattributes` forces LF everywhere (global `core.autocrlf=true` would have made
    checkouts CRLF). All files are LF now, so the "mixed endings" note shouldn't apply.
  - Git identity is repo-local: "tac-fps Dev" (mirrors mall-zombies).
  - The in-app Browser pane pauses requestAnimationFrame while hidden; check the loop with
    the pane visible (or after a screenshot), not from a background tab.
  - Not done: the "every src file is described in docs" forcing test from WORKFLOW.md.
- Shared files touched: created all of `src/config/*`; CLAUDE.md (Commands section);
  ARCHITECTURE.md (actual folder map, loop, coordinate conventions fixed: right-handed,
  +Y up, yaw 0 → −Z, +yaw = turn left, forward = (−sin yaw, 0, −cos yaw), pitch + = up,
  camera order 'YXZ'). CONTRACTS.md unchanged.

## 2026-11-08 — planning (Claude, Opus)
- Did: wrote the foundation docs — DESIGN, ARCHITECTURE, CONTRACTS, MILESTONES, WORKFLOW —
  plus CLAUDE.md and AGENTS.md. Design brainstormed with the project owner: single-player
  tactical FPS, Ghost Recon recon + Ready or Not CQB, hub/ops structure, mutual lethality,
  sound-driven AI, missions-as-data, perk-based progression. Controls locked.
- Next: **M0 — scaffold.** A fresh Claude Code (Opus) session: Vite + Three.js project
  that loads a blank scene, git init, folder structure per ARCHITECTURE.md, config stubs,
  node:test harness with one headless smoke test. Commit it. THEN start parallel lanes.
- Half-finished / watch out: nothing built yet — this is docs only. Do not start Codex's
  lane until M0 is committed (an empty repo gives two agents nothing to agree on).
- Shared files touched: created CONTRACTS.md (initial shapes — refine deliberately).
