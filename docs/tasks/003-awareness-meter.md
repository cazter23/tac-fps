# 003 — Awareness meter, militia archetype, awareness arcs, barks, civilian screams

**Status:** Waiting. Start after task 006 (detection and alert fixes) is merged; 006 runs
right after the integration milestone. The HUD to extend is `src/ui/hud.js`, which task 005
mounts in the game.

**Rule from the 2026-11-09 review (Q10):** a guard who loses sight of the player raises the
compound to Suspicious only if his awareness had passed the middle ("who's there?") threshold.
A flicker that decays doesn't count. Today any single tick of sight does; this task changes it.
Also: guards that are alert because of a nearby Suspicious state (task 006) fill awareness
faster, which is part of "readiness" in step 2.
**Size:** large; plan first. **Agent:** whoever owns the repo then (likely Claude Code: Opus to
plan, Sonnet to build).

This is step 1 of the stealth build order and the foundation for enemy archetypes.

## Read first

- `docs/design/stealth.md` (awareness meter section, alert dial, current implementation)
- `docs/brainstorm-session-2.md` (approved: archetypes, armor, awareness arcs, screams).
  Fold its content into `docs/design/` as part of this task (see step 7).
- `docs/design/target-experience.md` (the 30-second scene: this task makes its middle work)
- `docs/DIRECTION.md` decision log, `docs/CONTRACTS.md` (HudState, events, Settings)
- `src/enemies/ai/perception.js` (`createReactionTimer`, the seam to replace),
  `src/enemies/ai/stateMachine.js`, `src/config/enemies.js`

## Do

Start in plan mode: give the owner the plan in under 25 lines and wait for approval.
One numbered step per commit.

1. **Archetype data structure.** In `config/enemies.js`, make guards use an archetype bundle:
   awareness (base fill rate, decay rate, commit threshold), reaction time after commit,
   accuracy, check-in discipline, call-in speed, shouts (bool), challenge (bool), Suspicious
   behaviour, Alarm behaviour, pairs (bool), armor (default). Add all four archetypes from
   the brainstorm (militia, cartel, security, soldier), but **only militia is tuned in this
   task**; the others get placeholder values marked `// UNTUNED`. Fields whose systems don't
   exist yet (check-in, call-in, challenge, pairs, armor) are data only, commented `planned`.
   Mission spawns pick an archetype, and a spawn can override `armor`. The existing graybox
   guards become militia.
2. **The awareness meter**, replacing the fixed `reactionSeconds` at `createReactionTimer`. A
   per-guard awareness value from 0 to 1:
   - Fills while the guard can see the player, at the archetype's base rate times exposure
     factors (config): distance (slower far away), stance (crouched/slow-walking slower),
     position in the vision cone (slower at the edge), head-only exposure during a lean peek
     (slower), and a lighting factor hook that returns 1 for now (night/light visibility comes
     later).
   - Readiness: an unaware guard fills slowly; a guard already alert/investigating (heard
     something) fills faster; an engaged guard commits instantly.
   - Decays when the player is out of sight.
   - On reaching the commit threshold, the guard engages after the archetype's reaction time.
   - **First-shot warm-up:** the first shot after committing gets extra aim error (config).
   - Killing a guard before commit means he never reacts (surprise). That already holds; keep it.
3. **Barks:** emit `guard-bark { position, intensity }` (audio already plays it) when awareness
   first flickers (`mutter`), passes a middle threshold (`question`), and commits (`shout`).
   Add a short text bark near the HUD's centre or as a subtitle ("Hm?", "Who's there?", a
   shout). No repeated spam: a cooldown per guard per intensity.
4. **Awareness arcs on the HUD:** a small arc at the screen edge pointing toward each guard
   whose awareness is above zero, filling with it. Add the per-guard data (bearing relative to
   the camera, awareness 0-1) to the HudState contract; the HUD only draws it. **Always on by
   default**, not gated by tactical glasses. Add a Settings toggle (`awarenessArcs`, default
   true) to turn it off, with the settings UI and save default for older saves.
5. **Guards notice an escorted hostage:** a guard that sees an escorted (recruited) hostage
   fills awareness as though seeing the player, at a config factor (a loose prisoner is
   alarming), and investigates that position on commit if the player isn't visible.
6. **Civilian screams:** a civilian who sees the player (their existing sight check) emits a
   `sound` event of type `scream` (loudness in config) and flees or cowers per their behaviour.
   Hostages being escorted don't scream. A guard that hears a scream investigates it, **and
   the compound goes Suspicious** (add `scream` as a Suspicious trigger in the alert system and
   CONTRACTS). Add a scream synth to the audio bank. Once per civilian, not repeatedly.
7. **Docs:** fold `docs/brainstorm-session-2.md` into `docs/design/` (stealth.md for
   awareness, arcs and screams; a new `docs/design/enemies.md` for archetypes and armor, linked
   from DESIGN.md), then move the session file to `docs/archive/`. Update the "Current
   implementation" sections and CONTRACTS.md.
8. **Playtest prep:** use the `playtest-prep` skill. The checklist must cover sneaking up on
   a militia guard from behind and from the side, peeking with lean, getting noticed and
   breaking line of sight before commit, and a civilian scream.

## Out of scope (separate later tasks)

Takedowns and bodies, radio check-ins, call-ins, the security challenge, paired patrols,
armor hit rules and visible armor models, tuning cartel/security/soldier, soldiers v2
(coordinated searching and flanking), and light/shadow visibility.

## Design checks

- A militia guard who catches a glimpse of you at long range while you're crouched does
  **not** shoot you. His awareness rises, you hear a mutter, the arc shows it, and if you break
  line of sight it decays. Corners against an *unaware* guard can be won.
- An already-alert guard (who heard a shot) notices you much faster. Corners against an
  *alert* guard are still scary.
- A lean peek is noticeably safer than stepping out.
- The first shot from a guard who just committed misses more often than his later shots.
- With the arcs turned off in Settings, the barks still tell you what's happening.
- A civilian who sees you screams once, nearby guards go investigate, and the HUD alert shows
  Suspicious.
- A guard who sees your escorted hostage reacts.
- No guard ever kills a player he wasn't aware of: there's always a readable warning first.
- `npm test` and `npm run build` pass; existing tests aren't weakened.
