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

## 2026-11-08 — Asset pipeline (Claude Code, Opus) — branch `core`
- Did: set up how outside models/sounds get in. **Budget is $0** (owner): free/CC assets only.
  - `docs/ASSETS.md`: what's code vs asset, free sources, license rules (CC0/CC-BY ok, avoid
    -ND/-NC, web-distribution catch, no brand names on screen), Blender fix-up checklist
    (metres, grip origin, barrel along Blender +Y, `muzzle` empty, `mag` object, budgets).
  - `CREDITS.md`: one row per asset, added before the asset is committed.
  - `src/config/assets.js`: per-weapon `model` path + fit (scale/rotation/offset/muzzle);
    `model: null` = gray box. `src/assets/models.js`: browser-side glTF loader (cached,
    cloned). `weapons/viewModel.js` uses the model when set, puts the flash at the
    model's `muzzle` node, and keeps the gray box if the file is missing/broken.
  - `public/assets/weapons/`, `public/assets/audio/` created (empty).
  - Verified with a throwaway generated `.gltf` (loaded, stand-in swapped, flash moved to
    `muzzle`) and a missing path (rejected → gray box stays). Test file removed.
- Next: pick a free low-poly rifle + pistol that match each other, run them through the
  ASSETS.md checklist. Then gunshot sounds (needs an audio loader in `src/audio/`).
- Half-finished / watch out: no models committed yet; sound loading not built. View model
  shows the default weapon only (no weapon switching yet).
- Shared files touched: new `src/config/assets.js` (+ `config/index.js` export),
  CLAUDE.md (docs table), ARCHITECTURE.md (folder map: `src/assets/`, `public/assets/`).
  Committed only my hunk of `src/main.js` — the in-progress door/footstep work in the
  working tree was left uncommitted and untouched.

## 2026-11-08 — M1: fire discipline (Claude Code, Opus) — branch `core`
- Did: made sustained full-auto a bad idea, per owner feedback ("too easy to spray").
  - Fire selector: rifles start on **semi**; **B** cycles semi ↔ auto (`fire-mode` action,
    `fire-mode` event). Pistol is semi-only.
  - Recoil (`weapons/recoil.js`) rewritten: kick ramps up per shot in a string (cap 3×),
    sideways drift in one direction per string + jitter, and only 40% recovers (after
    0.12 s) — the rest moves the player's aim for real (`player.addAim`), so you pull
    down yourself. Measured, rifle on auto: 3 rounds settles 1.4° up, 10 rounds 8°,
    a full mag 29°. A string resets after 0.3 s off the trigger.
  - Magazines: 4 spare mags; reload swaps in the fullest spare and keeps the partial one
    (empty ones are dropped). Ammo is finite. HUD: `SEMI  30 / 30  4 mags`.
  - Tests: 19 green (selector, cadence, mag rules, ammo runs out, string climbs more than
    spaced shots and some climb is permanent).
- Next: play-tune `config/weapons.js` → `recoil` alongside `config/feel.js`. Gunfire noise
  (M2) is the other half of fire discipline.
- Half-finished / watch out: no invisible random spread, on purpose (recoil you see and
  fight, not dice). Mags don't refill anywhere yet. Gun model + wall clipping still later.
- Shared files touched: `config/weapons.js` (`fireMode` → `fireModes`, + `spareMags`, new
  recoil fields), `config/controls.js` (+ `fire-mode`: B), CONTRACTS.md (Weapon def
  updated to match), DESIGN.md (Controls: B selector, mag-based reload).

## 2026-11-08 — M1 gray box, first playable pass (Claude Code, Opus) — branch `core`
- Did: the whole M1 checklist, first pass, ready to be tuned by playing.
  - World: `config/maps/graybox.js` (walled compound: 3 buildings with doorways, interior
    rooms, crouch-height windows, low walls + crates outside). `world/blocks.js` turns Map
    data into AABBs (ground included); `world/collision.js` = ray vs box, cylinder pushout,
    support/headroom queries. `world/worldView.js` draws it (night lights, fog, 1 m grid).
  - Player (`player/controller.js`, pure logic): walk 2.6 / slow-walk 1.3 m/s with accel,
    toggle crouch (won't stand without headroom), hold-lean Q/E (eye clamped off walls,
    camera roll), vault (Space: over thin things, onto deep ones, crouched through windows;
    0.35–1.2 m tall). Step-up 0.3 m. No jump, no sprint.
  - Gun (`weapons/weaponState.js`): carbine, 600 rpm auto, 30 rounds, R reload 2.4 s,
    hitscan from the (leaned) eye, recoil kick that settles back. Hit marks
    (`weapons/hitMarksView.js`), box gun + muzzle-flash light (`weapons/viewModel.js`).
  - main.js: pointer lock (raw mouse where supported), click-to-play overlay, crosshair dot,
    ammo, F3 debug readout (pos/speed/stance/lean/fps).
  - Input gained `actionPressed` / `endTick` (edge presses survive between ticks).
  - Tests: 16 green — world geometry/collision, player outcomes (walls stop, doorways pass,
    vault cases, headroom, lean clamp), weapon cadence/semi/reload/hit.
- Next: **play it and tune** (`npm run dev`, click, F3). Likely first knobs, all in
  `config/feel.js`: `look.sensitivity`, `move.walkSpeed` / `slowWalkSpeed` / `accel`,
  `lean.offset` / `roll` / `rate`, `vault.duration`. Live-tweak without reload:
  `__game.game.player.stats.move.walkSpeed = 3`. Candidates after tuning: head bob /
  footstep sway, a live tuning panel, a dedicated kick key decision, weapon switch.
- Half-finished / watch out:
  - Recoil fully recovers (no permanent climb); fire mode is per weapon, no selector.
  - Vault ignores collision mid-motion (checked up front: mid-point + landing must fit).
  - The view-model gun can clip into walls (no separate render pass yet).
  - Hidden Browser pane = rAF paused; I verified by stepping `g.update()` from JS +
    screenshots, so *feel* hasn't been judged by a human yet.
- Shared files touched: `src/config/*` (feel filled in; weapons gained fireMode,
  reloadSeconds, range, recoil numbers; render gained lights/colours/viewModel/hitMarks;
  game gained startMap/seed; new `config/maps/`). CONTRACTS.md: **new draft Map shape**,
  Weapon def gained `fireMode`, `reloadSeconds`, `range`, recoil fields. ARCHITECTURE.md:
  logic-vs-view rule, game object, input interface, folder map.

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
