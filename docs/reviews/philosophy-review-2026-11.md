# Philosophy and code review — November 2026

Independent review of whether the game being built fits its design philosophy, and whether the
code needs refactoring. Nothing was fixed. This file is the only change on branch `review`.

## What was reviewed, and how

- **Commit:** `da6f268` (tip of `integration`, 10 commits ahead of `main`, not merged). The main
  folder was on `core`, 37 commits behind `main`, so it was not used. `integration` is the only
  branch with `tests/liveMission.test.js`.
- **Read:** `docs/PLAYBOOK.md`, `docs/DIRECTION.md`, `docs/tasks/002`–`004` and
  `docs/brainstorm-session-2.md` (untracked, read from the main folder); all nine
  `docs/design/` files, `DESIGN.md`, `ARCHITECTURE.md`, `CONTRACTS.md`, `MILESTONES.md`, `CLAUDE.md`,
  `AGENTS.md` and the ten newest DEVLOG entries at the reviewed commit. Then `src/` and `tests/`.
  Procedure: `docs/skills-staging/design-review/SKILL.md`.
- **Read in full:** everything under `src/` except the items below. Of the tests: `liveMission`,
  `lethality`, `missionDebrief`, `gameEvents`, `guardEvents`, `scoring`, `alert`, `perks`,
  `loadMission`, `validateMission`, `smoke` and `uiImports`.
- **Skimmed only:** `src/audio/synth.js`, `src/audio/demo.js`, `src/config/audioBank.js` (first
  45 lines each), `src/config/audioDemo.js`, and the CSS and HTML files. For the other test files:
  every test name, plus the body of each test cited here.
- **Ran once:** `npm test`: 343 passed, 0 failed, 34 s. `npm run build`: succeeded, with Vite's
  chunk-size warning (the game chunk is 643 kB).
- **Headless checks:** behaviour claims below were checked by running the real game through
  `createGame`, the way `tests/liveMission.test.js` does. The script and its output are in the
  appendix. "Check N" refers to its numbered lines.
- **Not done:** nothing was played in a browser. Anything about what a person sees or feels is
  labelled UNVERIFIED.
- **Citations:** `path:line` refers to the reviewed commit. Director files (`PLAYBOOK`,
  `DIRECTION`, `tasks/`) are cited from the main folder's untracked copies as read on 2026-11-09.

---

## Verdicts

**Part 1, philosophy.** The game fits its philosophy where the owner has already played it
(movement, gunfeel, lethality inside a room) and in the logic nobody has played yet (pay, trust,
lying intel). It does not yet fit where detection, alert and scoring meet, and those are the
systems the next phase builds on. Four things stand out. A guard killed by an unsuppressed shot
raises the Alarm himself, so no kill inside 18 m can be quiet. Once the compound is Suspicious or
on Alarm, every guard walks to one point, stops hearing, and stays there. Beyond 35 m guards can
neither see nor hear the player and do not react to being shot at, so the safest way to play is
from outside the fight. And a run that kills every guard unseen pays more than one that kills
nobody. The readable-warning rule is broken today, as everyone knows and task 003 plans to fix.
No blocker was found.

**Part 2, code.** The code is in good structural shape. The largest module is 307 lines, game
logic runs with no browser and no Three.js, input goes through actions, tunables are almost all
in config, and the economy, profile, map-graph and alert logic are tested hard. The weak points
are all at the seam between the two agents' lanes: two ways of reading config, two HUDs, an event
index nothing uses, mission data the live runner cannot complete, design docs that describe the
state before integration, and whole-mission tests that run with blind guards. Performance is not
a problem at planned sizes.

**Part 3, refactors.** Nothing needs a rewrite and nothing is large. Nine changes are
recommended, all small or medium. One is a reproduce-first bug fix to do now. Four belong in
Checkpoint C. Two should land before or with task 003, one before Nightingale goes live, and one
before the gear phase. Twelve areas are listed as do-not-touch.

## Scorecard

| Philosophy item | Verdict | Basis |
|---|---|---|
| Mutual lethality | **Holds** inside 35 m. **At risk** beyond it | H3 |
| Sound drives everything | **At risk** | H1, H2, M3 |
| Slow, deliberate CQB | **Holds** | caveat in M2 |
| Incomplete information | **Holds** in logic. Not in the live game yet (planned) | below |
| No power curve | **Holds** live. **At risk** in perk data and perk design | M8 |
| Stealth is a layer | **At risk** | H1, H2, H3, M2 |
| Behaviour, not health | **Holds** | below |
| Readable warnings | **Broken** (known, planned in task 003) | M1 |
| Morally gray, civilians as liabilities | **Holds** in logic. Not in the live game yet (planned) | below, L4 |
| Missions are data | **At risk** | H4, M6, L2 |
| Layered building | **Holds**, with seams to fix before named phases | M4, M5, M6 |

Items that hold, with the evidence:

- **Mutual lethality inside a room.** Rifle 100 damage against guard health 100, pistol 60,
  guard 50 against player 100 (`src/config/weapons.js:12`, `src/config/weapons.js:36`,
  `src/config/enemies.js:8`, `src/config/enemies.js:27`, `src/config/feel.js:7`). No health
  regeneration exists. `tests/lethality.test.js:22` asserts the one-or-two-hit rule from config.
- **Slow CQB.** No sprint (`src/config/feel.js:26`). Lean exposes a hittable head
  (`src/game/createGame.js:60`), doors open slowly or get kicked (`src/config/feel.js:15`).
- **Behaviour, not health.** One archetype, one health value, no armor. Nothing built
  contradicts the rule. `tests/lethality.test.js:22` only checks the `guard` archetype, so it
  needs extending when task 003 adds three more.
- **Incomplete information.** Lying intel is built and tested (`src/progression/intel.js:78`,
  `tests/intel.test.js:96`). The live game has no recon or intel yet, shows the alert level as
  text (`src/main.js:243`) and colours each guard by AI state (`src/enemies/enemyView.js:79`).
  Both are tuning aids today.
- **Civilians.** One civilian killed on a 500-credit government job costs 75 credits, the 100
  clean bonus, and a 35-point trust swing with the client (`src/progression/economy.js:98`,
  `src/progression/factions.js:30`). No karma field exists in the profile
  (`src/config/progression.js:26`). None of this reaches the live game until Checkpoint C.

---

## Findings

No blockers.

### High

#### H1. A guard killed by an unsuppressed shot raises the Alarm himself

**What happens.** The weapon announces the shot before it resolves the hit
(`src/weapons/weaponState.js:93`, then `src/weapons/weaponState.js:94`). The announcement becomes
a gunshot sound (`src/weapons/noise.js:13`). Every guard in earshot who is not already engaged
"reacts" at that instant, and the Alarm fires (`src/enemies/enemyManager.js:180`,
`src/stealth/alert.js:91`). Only then does the bullet kill him.

**Evidence.** Check 2: a lone guard with his back turned, shot from 10 m, gives
`shot-fired -> unsuppressed-shot-reacted -> alert-changed -> actor-hit -> entity-died`, all in
one tick, and the level ends at Alarm. From 19 m, outside the 18 m gunshot radius
(`src/config/audio.js:6`), the same kill leaves the level at Unaware.

**Design.** "**Surprise.** Killing an unaware guard inside his fuse prevents the reaction."
(`docs/design/stealth.md:55`). Alarm comes from "an unsuppressed gunshot a guard reacts to"
(`docs/design/stealth.md:16`).

**Why it matters.** Both weapons are unsuppressed (`src/config/weapons.js:19`,
`src/config/weapons.js:43`) and Alarm "Does not decay." (`docs/design/stealth.md:17`), so today
any kill inside 18 m ends stealth for the rest of the mission, even when nobody is left alive to
have heard it. The reaction is also instant, with no window like the 1–2 s call-in has.
Suppressors and takedowns will hide this later but not fix it: an unsuppressed first strike on
an isolated guard should still be a valid play. `tests/lethality.test.js:73` ("first strike
wins") passes because it runs with no mission, so no alert system is listening.

**Status.** Wrong. Not a planned gap.

#### H2. On Suspicious or Alarm, every guard walks to one point, stops hearing, and stays

**What happens.**
- Any alert change gives every living, non-engaged guard an order to go to one position,
  whatever the distance (`src/enemies/enemyManager.js:45`, `src/enemies/enemyManager.js:39`).
- A guard under an order ignores every sound except gunshots, and under an Alarm order ignores
  gunshots too (`src/enemies/enemyManager.js:178`, `src/enemies/enemyManager.js:179`).
- A guard under an order never finishes searching (`src/enemies/ai/stateMachine.js:80`).
- When the order ends, a guard with no patrol route stands where he ended up
  (`src/enemies/ai/stateMachine.js:99`). He does not go back to his post.
- Guards do not collide with each other (`src/enemies/enemyManager.js:71`).

**Evidence.**
- Check 4: one footstep heard by one guard. He investigates and gives up, the compound goes
  Suspicious 8 s in, and two guards 40 m away start walking to the footstep. A kick-loud noise
  2 m from one of them changes nothing. Forty seconds later all three stand idle within a metre
  of the footstep, and two of them are 40 m from their posts.
- Check 5, on the real mission: one shot in the air at the east breach. Ninety seconds later
  all four guards and both reinforcements stand on two points 0.2 m apart, beside the hostage,
  sweeping. Under an Alarm order they hear nothing, and Alarm never ends, so they stay.
- Check 6: a guard at 34 m sees the player for one tick. The compound is Suspicious 0.05 s
  later and guards 60–70 m away are walking to where the player stood.

**Design.** Suspicious: "Guards search, patrols tighten." (`docs/design/stealth.md:13`). Alarm:
"Guards converge, reinforcements arrive on a timer" (`docs/design/stealth.md:16`). The director
asked for the convergence (`docs/DIRECTION.md:79`). Nobody asked for the deafness, the permanent
relocation or the stacking, and the DEVLOG entry does not mention them (`docs/DEVLOG.md:18`).

**Why it matters.** This cuts against "Sound drives everything." (`docs/PLAYBOOK.md:26`): the
moment anything goes wrong, guards stop listening. It creates a lure: one noise empties every
post on the map for twenty seconds, and stationary guards never return. And Alarm does not flip
the tempo, it freezes it: the compound becomes one room with six men standing inside each other
and an empty map around them. `tests/liveMission.test.js:207` and `tests/liveMission.test.js:224`
assert the convergence. No test covers hearing under orders or the return to post.

**Status.** Convergence is as directed. The rest is agent-made and unrecorded. Needs decisions
(Q3).

#### H3. Beyond 35 m the fight is one-sided, and guards ignore fire that does not cross an 18 m circle

**What happens.** Guards see 35 m (`src/config/enemies.js:17`). A gunshot is heard within 18 m
(`src/config/audio.js:6`). The rifle reaches 200 m (`src/config/weapons.js:18`) and fog ends at
110 m (`src/config/render.js:8`). Nothing in a guard reacts to a bullet striking near him, a
miss, or the man beside him dropping: the only listener for bullet impacts is the hit-mark view
(`src/weapons/hitMarksView.js:27`).

**Evidence.**
- Check 3: two guards facing the player at 40 m. The first is shot. The second, 3 m away and
  looking straight at the shooter, stays idle. Both die. Zero shots returned, peak alert Unaware.
- Check 7, on the real mission with default config: from one step behind the spawn point the
  yard guard is 37.5 m away. He is shot at the first tick. The player then stands still for
  four minutes: no shots returned, no alert change.
- Check 1: the same player standing still on the spawn point is dead at 4.4 s. A throwaway run
  (not in the appendix) shows it is the same yard guard, who first sees him from 35 m.

**Design.** "One or two hits kills anyone, including you." (`docs/PLAYBOOK.md:24`). The design
docs say nothing about guards reacting to incoming fire. That is a gap in the design, not only
in the code.

**Why it matters.** On any map with a sight line over 35 m, the lowest-risk play is to thin the
compound from outside at no risk, and it still earns strict ghost (M2). That is the opposite of
mutual lethality and of CQB. The hearing radii are marked as placeholders
(`src/config/audio.js:2`), so the numbers are expected to move; the missing reaction to fire is
not a number.

**UNVERIFIED.** Whether a person can see and hit a guard at 37 m in the night render. Fog at
110 m suggests yes. To check: play the south gate, step back once, shoot the yard guard.

**Status.** Placeholder numbers plus an undesigned stimulus. Needs decisions (Q2).

#### H4. Four of the five registered rescue missions cannot be completed by the live runner, and the validator accepts them

**What happens.** The runner finds hostages by `role: 'hostage'`
(`src/game/missionRunner.js:12`), and only a hostage in that role can be freed
(`src/enemies/hostageEscort.js:14`). The graybox mission has the role
(`src/config/missions/graybox-dev.js:64`). The rescue template, Nightingale and Proxy do not
(`src/config/missions/rescue-01.js:21`, `src/config/nightingale.js:114`,
`src/config/missions/contracts.js:71`), and Breakwater inherits the template
(`src/config/missions/contracts.js:82`).

**Evidence.** Check 9: of the five, only `graybox-dev` gives its hostage the role. Moving
`rescue-01` onto the graybox map by editing data only, with the player standing in front of the
hostage, gives no recruit target and a phase that stays at `op`.

**The validator does not catch it.** It checks `role` only when present
(`src/mission/validateMission.js:66`) and checks only that an objective's event name is a
non-empty string (`src/mission/validateMission.js:35`). Lullaby's objective waits for
`entity-captured` (`src/config/missions/contracts.js:51`), which no code emits and which is not in
the event index. `itemSpawns` are validated (`src/mission/validateMission.js:69`) but nothing in
`src/` uses them, so the intel missions cannot complete either. That last part is planned work.

**Contract.** "Civilian spawns with `role: 'hostage'` emit the hostage death kind."
(`docs/CONTRACTS.md:119`).

**Why it matters.** Nightingale is the exit test for phase 2, and task 004 step 9 deploys this
data. The first symptom will be a hostage who cannot be freed, found after the hardest build in
the project. `tests/missionDebrief.test.js:13` uses `rescue-01` with a hand-built runner and
passes, which is why nothing flagged it (M7).

**Status.** Wrong: data drifted from the live contract.

### Medium

#### M1. A guard kills with no warning (known, planned), and one rule needs settling before task 003

**Evidence.** Check 1: standing still at the default insertion, the first guard shot comes at
3.0 s and the player is dead at 4.4 s, with zero barks. A throwaway run (not in the appendix)
adds that the guard first saw the player at 2.6 s from 35 m, and that across 20 seeds at 5 m and
10 m the first shot comes 0.38 s after sight and death at 0.58 s. The reaction is a fixed timer
(`src/config/enemies.js:19`, `src/enemies/ai/stateMachine.js:32`). The only cue is the guard's
debug colour (`src/enemies/enemyView.js:79`).

**Planned.** "Guards use a fixed 0.4 s sight reaction before engaging."
(`docs/design/stealth.md:85`). Task 003 replaces it. Not reported as wrong.

**What 003 should settle first.** Today any loss of sight after even one tick of visibility
makes the whole compound Suspicious (`src/enemies/enemyManager.js:154`,
`src/stealth/alert.js:74`, check 6). With an awareness meter that flickers and decays, every
flicker would do that. The 003 brief does not say when a glimpse counts (Q10).

#### M2. Killing every guard unseen pays more than killing nobody, and two bonuses reward speed and shooting

**Evidence.** Ghost flags depend only on peak alert (`src/mission/runStats.js:63`). The
performance award is 200, plus 50 × accuracy, plus 50 × the unused share of a 300 s window, plus
100 if clean (`src/progression/scoring.js:23`, `src/config/scoring.js:2`). On a 500-credit
contract, by hand or through `settleContract`:

| Run | Performance | Stealth | Total |
|---|---|---|---|
| No shots, never detected, 10 min | 300 | 200 | 1000 |
| Nine guards shot from range, never detected, 4 min | 360 | 200 | 1060 |
| Suspicious once, no kills, 10 min | 300 | 125 | 925 |
| Alarm, nine kills, 60% accuracy, 4 min | 340 | 0 | 840 |
| Same, plus one civilian killed | 240 | 0 | 665 |

**Why it matters.** Loud is 16% behind a pure ghost, so both are viable, which is the design.
But a player who fires no shot gets zero accuracy bonus (`tests/scoring.test.js:17` pins this),
and a 300-second clock sits beside a pillar that says slow. Combined with H3, the best-paid run
is the long-range sweep.

**Status.** The ghost rule matches the decision log (`docs/DIRECTION.md:68`). The time and
accuracy bonuses are older agent-made scoring. Needs decisions (Q1, Q6).

#### M3. Footsteps: crouching changes nothing, and noise only matters inside 4 m

**Evidence.** Loudness is chosen by whether the slow-walk key is held, nothing else
(`src/player/footsteps.js:18`). Check 10: a crouched walk at full pace is 1.56 m/s with
loudness 4, the same as standing. Radii: walk 4 m, slow-walk 1.6 m
(`src/config/audio.js:8`, `src/config/audio.js:17`), against 35 m of sight. The escorted hostage
copies the player's key state rather than the player's pace
(`src/enemies/civilianManager.js:47`). The live HUD has no noise meter; one exists in
`src/ui/hud.js:17` but the game does not mount it (M6).

**Design.** "Noise is the main way you get caught." (`docs/PLAYBOOK.md:26`). "Player crosses
gravel slow because the noise meter says so" (`docs/design/target-experience.md:6`).

**Why it matters.** Today sight is how you get caught. Noise matters only within a few steps
behind a guard. That may be right once interiors are tight, but nobody has chosen it.
The gear design also needs boots and rigs to change footstep noise
(`docs/design/gear-and-operator.md:59`), and there is no place in player stats for that yet (M5).

**Status.** Tuning, plus two small code gaps (Q5).

#### M4. Two ways of reading config; the live alert system ignores the config the game was given

**Evidence.** The 3D core takes one injected `config` object (`src/game/createGame.js:30`,
`src/config/index.js:15`). The logic lane imports its own config files directly:
`src/stealth/alert.js:1`, `src/progression/scoring.js:1`, `src/recon/tagging.js:1`,
`src/mapgraph/geometry.js:1` and others. `stealth`, `scoring`, `loadout`, `recon`, `contracts`
and `intel` are not in the config index. The runner builds the alert system without passing any
tuning (`src/game/missionRunner.js:50`), so the cooldown always comes from the file
(`src/stealth/alert.js:61`).

**Why it matters.** Tests tune the game by cloning config (`tests/liveMission.test.js:30`) but
cannot shorten the 20 s cooldown, so `tests/liveMission.test.js:219` steps 1,200 ticks instead.
More important, task 003 adds archetype tuning and a new Suspicious trigger, and difficulty
design is still open: both want per-game or per-mission alert tuning.

**Status.** Convention drift between lanes. Fix only where the live game is affected (R4).

#### M5. Shot noise and footstep cues are worked out from static config by weapon id

**Evidence.** `shot-fired` carries only the weapon id (`src/weapons/weaponState.js:93`). The
hearing side looks that id up in config to decide suppressed or not
(`src/weapons/noise.js:14`). The playback side does the same and hard-codes `'pistol-basic'`
(`src/audio/audioLogic.js:77`). Player footsteps carry no pace, so playback detects slow-walk by
comparing the loudness number for exact equality (`src/audio/audioLogic.js:66`).

**Why it matters.** The gunsmith puts a suppressor on a weapon as an attachment
(`docs/design/gear-and-operator.md:14`). An attachment on one carried weapon cannot change what
config says about the base weapon id, so a fitted suppressor would be heard as a gunshot. Boots
that scale footstep loudness would break the equality test and slow-walk would play the walk cue.

**Status.** Not wrong today. Blocks the gear phase (R6).

#### M6. Two HUDs, no live producer for `HudState`, and this mission's text is hard-coded in the browser entry

**Evidence.** The game builds its own HUD inline (`src/main.js:140`, `src/main.js:237`). The
contract HUD, with noise meter, compass and tag markers, is `mountHud` (`src/ui/hud.js:12`), and
only the demo page mounts it (`src/ui/hudPreview.js:6`). The contract says `HudState` is
"Produced by the browser game adapter and consumed by `ui/hud.js`" (`docs/CONTRACTS.md:476`); no
adapter exists. `src/main.js` also hard-codes the mission title and hint (`src/main.js:92`), the
result titles (`src/main.js:207`), labels for two objective types (`src/main.js:240`) and "South
gate extraction" (`src/main.js:245`).

**Why it matters.** Task 003 step 4 is written against the contract HUD: "Add the per-guard
data" to "the HudState contract; the HUD only draws it" (`docs/tasks/003-awareness-meter.md:51`).
The live HUD is not that one. And a second mission would show `undefined · active` for any
objective type other than rescue or extract.

**Status.** Known integration work for Checkpoint C. Reported because 003 depends on it (R2, R3).

#### M7. Tests that would still pass if the integration broke

- **Whole-mission tests run with blind guards.** Both rescue walk-throughs set
  `vision.range = 0` (`tests/liveMission.test.js:31`, `tests/liveMission.test.js:89`). The escort
  and extraction path is real. No test has a guard see the player during a mission, so nothing
  ties sight to the alert level.
- **The debrief test builds its own runner.** `tests/missionDebrief.test.js:12` wires
  objectives, phases, stats and alert by hand, for a mission the real runner cannot finish (H4),
  and feeds it `takedown` events no live code emits (`tests/missionDebrief.test.js:44`).
- **The event inventory test compares two lists with each other.**
  `tests/gameEvents.test.js:7` checks the `EVENTS` constants against the table in CONTRACTS.
  Nothing in `src/` uses `EVENTS` (`src/game/events.js:3` is its only appearance), so a
  misspelled event at an emit site, or `entity-captured`, passes.
- **No test goes from a live run to money.** `scoreRun` is called in `src/` only by the preview
  (`src/ui/preview.js:32`) and `settleContract` only by the simulated hub (`src/ui/hub.js:78`).
  CONTRACTS says "the runner calls `scoreRun(stats.snapshot)`" (`docs/CONTRACTS.md:753`). It
  does not yet.
- **Uncovered rules:** hearing under orders, return to post, and the order of shot and Alarm.

The pure-logic suites (economy, profile migration, factions, intel, map validation, alert state
machine, doors, navigation, weapon cadence) are specific and would catch regressions.

#### M8. Perk data contradicts "never stronger stats", and the designed perk list is mostly stat buffs

**Evidence.** Quick Peek multiplies lean rate by 1.2 with no cost
(`src/config/progression.js:81`). `applyPerks` multiplies player stats
(`src/progression/perks.js:11`). No live code calls it (the game builds stats straight from
config, `src/game/createGame.js:48`), so nothing is stronger yet.

**Design.** "**No power curve.** Progression gives options, information and access, never
stronger" stats (`docs/PLAYBOOK.md:34`). The same design lists faction perks: "breath control
(steadier aim), breaching discipline (kicks stun longer)" (`docs/design/progression-and-economy.md:57`)
and "faster takedowns, quieter movement on hard floors" (`docs/design/progression-and-economy.md:61`).

**Why it matters.** Those are stat increases by any plain reading. Either the rule means "no
damage or health", or these perks need a cost. Decide before M9 builds the catalogs (Q7).

#### M9. Design docs on this branch describe the state before integration

- `docs/design/stealth.md:99` says the runner "still needs to drive the alert system" and lists
  `player-sight-lost`, `investigation-ended` and `unsuppressed-shot-reacted` as pending. All
  three are emitted (`src/enemies/enemyManager.js:162`, `src/enemies/enemyManager.js:167`,
  `src/enemies/enemyManager.js:181`), and `docs/CONTRACTS.md:58` says so.
- `docs/MILESTONES.md:32` says "The mission runner and drone are stubs." The runner is built
  (`src/game/missionRunner.js:7`).
- `docs/design/art-and-audio.md:25` says "The graybox still needs playback wiring." It is wired
  (`src/main.js:69`).
- `docs/ARCHITECTURE.md:107` gives a `createGame` signature without `loadout` or `insertionId`
  (`src/game/createGame.js:29`), and its folder map has no `stealth/`, `recon/`, `mapgraph/` or
  `settings/`.

**Why it matters.** A fresh director chat reads these first. Refresh them in the Checkpoint C
handoff.

### Low

- **L1. "Two ways in" is a warning, not an error.** `src/mapgraph/validateMap.js:191` pushes a
  warning. The playbook says "a validator enforcing two ways into every room"
  (`docs/PLAYBOOK.md:83`) and the map rules sit under "Core rules (every map follows these)"
  (`docs/design/maps.md:26`). Nightingale passes with no warnings (`tests/nightingale.test.js:9`),
  so nothing is broken today (Q8).
- **L2. Mission data lives in three places.** Alert rules for three contract missions are in
  `src/config/stealth.js:5` and merged at `src/config/missions/index.js:10`. The map graph
  carries guard, civilian, insertion and extraction data (`src/config/nightingale.js:102`) that
  the mission copies (`src/config/missions/contracts.js:59`). The design says "Missions reuse the
  same systems and maps." (`docs/DESIGN.md:34`); a map that owns its spawns cannot be reused (Q9).
- **L3. Unused code.** `src/drone/drone.js:3` and `src/drone/tagging.js:3` are M0 stubs with no
  importers (the real registry is `src/recon/tagging.js:3`). `src/mission/missionLoader.js:1` has
  no importers. `hasPerk` (`src/progression/perks.js:23`) and `EVENTS` are used only by tests.
  `createAlertSystem` takes an unused `_rng` (`src/stealth/alert.js:13`). Small duplication,
  not worth a pass: the ghost flags are derived twice (`src/mission/runStats.js:63`,
  `src/ui/preview.js:34`), and a position check is written three times
  (`src/mission/validateMission.js:5`, `src/mapgraph/geometry.js:11`,
  `src/audio/audioLogic.js:49`).
- **L4. Guard bullets hit hostages but pass through other civilians.** Only the hostage role is
  tested against a guard's shot (`src/enemies/enemyManager.js:93`), and
  `tests/civilian.test.js:140` pins it. Guards can never cause a civilian death, so civilians
  are a liability only for the player's own fire (Q11).
- **L5. Performance: no problem at planned sizes.** Graybox is 65 boxes and Nightingale derives
  105 wall segments. Check 8: about 5 ms per path, about 70 ms for a search with no route,
  because it floods the whole 230,400-cell grid (`src/world/navGrid.js:21`). Throwaway
  measurements on this machine: a tick costs 0.04 ms with 4 guards and 0.3 ms with 9 under
  Alarm; the tick an Alarm starts costs 10–17 ms with 4–16 guards because every guard paths at
  once; 9 guards asked for 120 paths in 10 s while the shared last-known position moved
  (`src/enemies/enemyManager.js:37`). Raycasts and collision are brute force over all boxes
  (`src/world/collision.js:38`), and the view makes one mesh per box
  (`src/world/worldView.js:26`). None of it needs work until Nightingale is playable and
  measured. Task 004 points at "the existing view/batching code"
  (`docs/tasks/004-mapgraph-builder.md:29`); the view does no batching.
- **L6. Three of five alert consequences only log.** `intel-wiped`, `target-flees` and
  `extraction-hot` reach `console.info` (`src/game/missionRunner.js:45`). Planned, and recorded in
  the DEVLOG (`docs/DEVLOG.md:100`).
- **L7. A few numbers outside config.** The nav grid's height band defaults to 0.3–1.8
  (`src/world/navGrid.js:19`) and is not passed from config (`src/game/createGame.js:86`), so it
  silently duplicates step height and body height. The torso aim point is 0.6 of body height
  (`src/game/createGame.js:59`). Faction trust reuses `oppositionLoss` as the reduced gain
  (`src/progression/factions.js:28`), so tuning one moves the other.
- **L8. Player health reads config, not player stats.** `src/game/createGame.js:137`. The
  architecture rule is "systems read that object, not config, at runtime"
  (`docs/ARCHITECTURE.md:50`). Matters when armor and med kits arrive.
- **L9. The shared last-known player position never expires.** `src/enemies/enemyManager.js:156`
  records it for every guard from any guard's sight, at any alert level, for the whole attempt.
  An Alarm ten minutes after a glimpse sends everyone to the old glimpse.
- **L10. Style differs between lanes, harmlessly.** Claude-lane files open with a comment
  explaining the module; logic-lane files mostly have none. Not worth a pass.
- **L11. The earlier M1/M2 review's twelve findings each have a fix in place**
  (`docs/REVIEW-2026-11.md`): a named test, a config entry or a contract note now exists for
  fall-through, leaned head hit volume, vault clearance, actor ids, doors through walls,
  pointer-lock pause, cadence, restart doors, payload docs, literals, and the loop and input
  tests. The fixes were not re-tested one by one here. Only doc drift has returned (M9).
- **L12. No module is oversized.** Two are doing several jobs: `src/main.js` (307 lines: boot,
  HUD, settings panel, debug keys, mission text; see M6) and `src/enemies/enemyManager.js` (196
  lines: perception, orders, shooting, hearing).

### Not built yet, as planned (not findings)

Awareness meter, barks and arcs; takedowns, bodies, check-ins and call-ins; archetypes and armor;
civilian screams and fleeing; drone recon and tags; the MapGraph 3D builder and multi-floor
navigation; gear slots, gunsmith and gadget effects; live debrief and settlement; the desk hub;
narrative fields; analog doors and sound masking. The code that exists does not make any of
these harder, except where M4, M5 and M6 say so.

Events that have a listener and no live emitter yet, all planned: `guard-bark`
(`src/audio/audioLogic.js:84`), `body-found`, `checkin-missed` and the three call-in events
(`src/stealth/alert.js:74`, `src/stealth/alert.js:80`), `takedown` (`src/mission/runStats.js:32`)
and `tag-placed` (`src/config/missions/hvt-01.js:13`). The exception is `entity-captured` (H4),
which is in no contract. For the events the live game does emit, the payloads read here matched
CONTRACTS field for field: `alert-changed`, `investigation-ended`, `player-sight-lost`,
`entity-died`, `entity-reached` and `shot-hit`.

What task 004 will have to touch, so its size is not a surprise: the nav grid is one
two-dimensional grid with a fixed height band (`src/world/navGrid.js:19`); guard movement,
arrival tests and the hostage's straight-line shortcut are all x/z only
(`src/enemies/enemyManager.js:71`, `src/enemies/ai/stateMachine.js:139`,
`src/enemies/hostageEscort.js:34`); door slabs start at y = 0 (`src/world/door.js:25`); the
world has one ground box (`src/world/blocks.js:82`); the listener floor is the literal 0
(`src/main.js:274`). Sight, hearing and collision already work in three dimensions.

---

## Refactor recommendations

Each is written to become a task brief. Sizes: small is under a session, medium is a session.

**R1. Stop a dying guard raising the Alarm.** *Now. Small. Use the `fix-bug` skill.*
- Change: write the failing test first (lone guard, back turned, shot at 10 m inside a mission:
  the level stays Unaware). Then make an unsuppressed shot count as "reacted to" only by a guard
  who is still alive after the shot resolves. If Q4 is answered "after a delay", add the delay
  from config at the same time.
- Why: H1.
- Risk: `tests/liveMission.test.js:27` expects a shot in the air to raise Alarm. That must
  still pass.
- Files: `src/weapons/weaponState.js`, `src/enemies/enemyManager.js`, `tests/liveMission.test.js`.

**R2. Make the game page take its mission from data.** *Now, in Checkpoint C. Small to medium.*
- Change: `src/main.js` reads mission id, insertion and loadout from a deployment record, not
  `config.game.devMission`. Move title, hint, result titles, objective labels and extraction
  name into mission data. On `mission-ended`, call `scoreRun` and store the result for the hub.
- Why: M6, and CONTRACTS already promises the `scoreRun` call.
- Risk: pointer lock and audio unlock need a manual browser check.
- Leave alone: turning `main.js` into something mountable inside one page. Do that only if the
  owner chooses a single-page app (Q12).

**R3. One HUD.** *Checkpoint C, or first step of task 003 at the latest. Medium.*
- Change: build the `HudState` adapter in the browser side, mount `ui/hud.js`, delete the
  inline ammo, mission and prompt elements from `src/main.js`. Keep health, hurt flash and the
  debug readout. Add the alert level to `HudState`.
- Why: M6. Task 003 step 4 assumes this HUD.
- Risk: changes what the owner sees. Include in the playtest checklist.

**R4. Let the live game pass alert tuning in.** *Before task 003. Small.*
- Change: add `stealth` to `src/config/index.js`; `createAlertSystem` takes tuning as a
  parameter with the current file as default; the runner passes `g.config.stealth`. Do the same
  for `scoring` when R2 wires `scoreRun`. Do not convert the rest of the logic lane.
- Why: M4.
- Risk: low. Existing alert tests keep the default.

**R5. Fix the alert response rules.** *Before the phase 1 playtest. Medium. Needs Q3 answered first.*
- Change, by default if the director has no other view: guards keep hearing while under an
  order; Suspicious orders only guards within a configured distance of the cause; a guard with
  no route remembers his post and returns to it; guards arriving at the same point spread out;
  Alarm guards search outward from the last-known position after reaching it; the shared
  last-known position gets an age.
- Why: H2, L9.
- Risk: touches `src/enemies/enemyManager.js` and `src/enemies/ai/stateMachine.js`, which task
  003 also rewrites. Run it as the first step of 003 or directly before it, not in parallel.
  `tests/liveMission.test.js:207` asserts that every guard investigates; that test encodes the
  current rule and will need the director's approval to change.

**R6. Carry noise on the weapon and the player, not in lookups.** *Before phase 3 (gear). Small.*
- Change: the weapon instance exposes its effective noise type; `shot-fired` carries it;
  `src/weapons/noise.js` and `src/audio/audioLogic.js` read the payload. Player footsteps carry
  `pace` and multiply loudness by a new value in player stats. Remove the loudness-equality test.
- Why: M5, M3.
- Risk: a contract change to `shot-fired` and `SoundEvent`. Flag it in DEVLOG.

**R7. Make mission data honest.** *Before phase 2 (Nightingale live). Cheap enough to do now. Small.*
- Change: add `role: 'hostage'` to the rescue template and the Nightingale graph, and carry it
  through `missionAnchor`. In the validator: every `completeOn` and `failOn` event must be in the
  event index, and an `entity-reached` objective must name the player or a hostage-role spawn.
  Move the three alert-rule sets from `src/config/stealth.js` into their missions.
- Why: H4, L2.
- Risk: Lullaby's `entity-captured` will then fail validation. Add the event to the contract as
  planned, or mark the mission not deployable.

**R8. Four tests that tie the layers together.** *With Checkpoint C. Small each.*
- A sighted mission test: default config, idle at the gate, the player dies and the alert level
  is asserted. After task 003, the same test asserts a bark came first.
- A live run through `scoreRun` and `settleContract`, asserting the invoice.
- Replace the inventory test: either emit sites use `EVENTS`, or the test scans `src/` for
  emitted names and compares them to the contract.
- Extend `tests/loadMission.test.js`: every mission with a rescue objective has a hostage-role
  spawn.
- Why: M7. No existing test is weakened.

**R9. Remove unused code and refresh the docs.** *Any time; with the Checkpoint C handoff. Small.*
- Change: delete `src/drone/`, `src/mission/missionLoader.js`, the `_rng` parameter. Update the
  "Current implementation" sections, MILESTONES and the ARCHITECTURE folder map.
- Why: L3, M9.
- Risk: none. ARCHITECTURE names `missionLoader.js`; update it in the same commit.

**Not recommended now.**
- Splitting `src/enemies/enemyManager.js`. It holds perception, orders, shooting and hearing in
  196 lines. Task 003 will reshape it; split it there if it grows, not before.
- Any navigation or collision speed-up. L5 shows no need. Measure Nightingale first.
- Unifying config across the whole logic lane. Only the live-game path matters (R4).
- Multi-floor preparation. It is task 004.

## Do not refactor

These are solid and other things lean on them.

- **The fixed-step loop and action input** (`src/core/loop.js`, `src/core/input.js`) and the
  headless `createGame` with `tests/helpers/headlessGame.js`. Every check in this review ran
  through them without a browser.
- **The player controller and its feel numbers** (`src/player/controller.js`,
  `src/config/feel.js`). The owner approved the feel, and the DEVLOG lists the body and speed
  numbers as load-bearing (`docs/DEVLOG.md:489`).
- **Weapon state and recoil** (`src/weapons/weaponState.js`, `src/weapons/recoil.js`). Approved
  gunfeel, cadence tested at awkward rates. R1 and R6 touch the event payload only.
- **The box world and collision** (`src/world/blocks.js`, `src/world/collision.js`). Simple,
  tested, already three-dimensional. No physics engine, no spatial index yet.
- **The event bus** (`src/game/events.js:46`). Its synchronous delivery is what makes ordering
  testable. Do not make it asynchronous or queued.
- **Objectives, phases and run stats** (`src/mission/objectives.js`, `src/mission/phases.js`,
  `src/mission/runStats.js`). Small, data-driven, tested.
- **The alert state machine** (`src/stealth/alert.js`). Deterministic and well tested. Change
  what feeds it and how it is tuned, not how it works.
- **Economy, factions, intel, contracts, profile and migrations** (`src/progression/`). The most
  thoroughly tested code in the repo, with versioned saves. Only one session at a time may bump
  the profile version.
- **Map-graph validation and derivation** (`src/mapgraph/`). Pure, tested, and the input to
  task 004.
- **`hearersOf`** (`src/sound/soundModel.js:2`). Eighteen lines, and the place where occlusion
  and masking will go. Keep its shape.
- **The single damage path** (`src/player/health.js:23`). Armor and med kits hook in here.
- **Doors and single-floor navigation** (`src/world/door.js`, `src/world/navGrid.js`). Extend
  them per floor in task 004; do not rewrite them.

---

## Agent-made decisions to approve or reverse

Found in code. "Logged" says whether one of the ten newest DEVLOG entries states it.

| # | Decision | Where | Logged |
|---|---|---|---|
| 1 | A guard reacts to an unsuppressed shot the instant he hears it | `src/enemies/enemyManager.js:180` | No |
| 2 | Guard gunfire also counts as an unsuppressed shot for Alarm | `src/weapons/noise.js:18` | No |
| 3 | Guards under an order ignore sounds | `src/enemies/enemyManager.js:178` | No |
| 4 | All guards share one last-known player position, with no expiry | `src/enemies/enemyManager.js:156` | Partly (`docs/DEVLOG.md:20`) |
| 5 | A guard with no route stays where an investigation ends | `src/enemies/ai/stateMachine.js:99` | No |
| 6 | One tick of sight, then loss, makes the compound Suspicious | `src/enemies/enemyManager.js:154` | No |
| 7 | Guard bullets hit hostages but not other civilians | `src/enemies/enemyManager.js:93` | Hostage half only |
| 8 | Time and accuracy bonuses in the performance award | `src/progression/scoring.js:25` | In an older entry (`docs/DEVLOG.md:364`) |
| 9 | "Two ways in" is a warning | `src/mapgraph/validateMap.js:191` | No |
| 10 | Restart is bound to the reload action | `src/game/createGame.js:210` | Yes (`docs/DEVLOG.md:67`) |
| 11 | Trust numbers: neutral 40, rival loss 16, alternating jobs settle at 68/68 | `src/config/progression.js:3` | Yes (`docs/DEVLOG.md:314`) |
| 12 | Patrol intel is scoped to the reported guard count | `src/progression/intel.js:118` | Yes (`docs/DEVLOG.md:290`) |
| 13 | Nightingale's seven patrols are generated in a row, 3 m apart, all on the same timing | `src/config/nightingale.js:105` | No. Placeholder standing in for authored patrols |

## What to watch for when the owner plays

- **South gate, step back once, shoot the yard guard.** Can you see him? Does anything respond? (H3)
- **Shoot one guard from close behind, with nobody else near.** Does the HUD go to Alarm? (H1)
- **Let one guard hear a footstep, then hide and watch the others.** Do they all leave? Do the
  stationary ones come back? (H2)
- **Raise the Alarm, then walk around the yard.** Is anyone left outside house B? (H2)
- **Stand at the south gate and do nothing.** How long, and did anything warn you? (M1)
- **Crouch-walk past a guard's back, then slow-walk.** Is the difference what you expect? (M3)

---

## Questions for the owner and director

1. **What is a ghost run?** Today it means "the compound never reached Alarm", and kills do not
   matter. Should a run that kills every guard unseen pay the same as, or more than, one that
   kills nobody? (M2)
2. **What should happen when a guard is shot at and not hit, or sees the man next to him drop?**
   The design has no rule. And should a gunshot carry further than a guard can see? Today it is
   18 m against 35 m. (H3)
3. **How wide is the response to Suspicious and to Alarm?** The whole compound, or guards near
   the cause? Do guards keep listening while they respond? Where do stationary guards go
   afterwards? On Alarm with the player unseen, should guards hold the hostage, hunt, or both? (H2)
4. **Is the Alarm from a heard gunshot instant, or does the guard need a moment**, the way a
   call-in takes 1–2 s and can be stopped? (H1)
5. **Which is the default pace?** The playbook says "Slow-walk is the default pace."
   (`docs/PLAYBOOK.md:28`). The controls make walking the default and slow-walk a held key
   (`src/player/controller.js:145`). Should crouching make footsteps quieter? (M3)
6. **Should the debrief reward speed and accuracy at all?** (M2)
7. **Are perks that improve a number allowed** (steadier aim, quieter steps, faster takedowns,
   faster lean)? If yes, what is the rule that separates them from a power curve? If no, each
   needs a cost or a different effect. (M8)
8. **Is "every room has two ways in" a rule that fails validation, or a guideline that warns?** (L1)
9. **Can one map be used by several missions with different guards and entries?** If yes, spawns
   belong in the mission, not the map graph. (L2)
10. **With the awareness meter, when does a glimpse make the compound Suspicious?** At any
    flicker, or only after awareness passes a threshold? Task 003 needs this written down. (M1)
11. **Can guards' bullets kill civilians?** Hostages yes, by decision. Other civilians no, by
    an older test. Crossfire near civilians would make them a liability in firefights too. (L4)
12. **What shape is Checkpoint C?** One page that mounts and unmounts the game, or a hub page
    and a game page that hand off through saved data? The second needs far less change (R2).
13. **Are the guard state colours staying until arcs and barks exist?** They are the only
    warning in the game today, and they also show the player exactly what each guard is thinking.

---

## Appendix: the headless checks

Save the script outside the repo and run it from the repo root at `da6f268`:
`node --input-type=module < path/to/script.mjs`. It imports `src/` and writes nothing. In checks
4 to 7 the player is placed by setting the position directly, the way
`tests/guardEvents.test.js:13` does, so that only the guards' rules are observed.

Output at the reviewed commit (timings in check 8 depend on the machine):

```
1. idle at the gate: died at 4.4 s, first guard shot at 3.0 s, barks 0
2. lone guard at 10 m: shot-fired -> unsuppressed-shot-reacted -> alert-changed -> actor-hit -> entity-died | alert alarm
2. lone guard at 19 m: shot-fired -> actor-hit -> entity-died | alert unaware
3. 40 m: second guard after the first dies: idle | guard shots 0 | kills 2 | peak alert unaware | hp 100
4. suspicious at 8.1 s | near:search@(0.0,-7.2) east:investigate@(39.9,-10.0) west:investigate@(-39.9,-10.0) | east guard retargeted by a kick-loud noise 2 m away: false
   40 s later: near:idle@(0.0,-7.2) east:idle@(0.8,-6.5) west:idle@(-0.8,-6.5) | alert unaware
5. alarm | guard-house-a:search@(5.9,-8.2) guard-shed:search@(6.1,-8.2) guard-yard:search@(5.9,-8.2) guard-hall:search@(5.9,-8.2) guard-1:search@(6.1,-8.2) guard-2:search@(6.1,-8.2)
6. suspicious at 0.05 s | watcher:investigate->(0,0) far1:investigate->(0,0) far2:investigate->(0,0)
7. yard guard shot from 37.5 m: alive false | after 240 s: player playing, hp 100, guard shots 0, alert changes 0
8. boxes 65 | gate -> shed: 4.9 ms per path | same goal with the shed door treated as a wall (no route): 71.5 ms
9. hostage role: graybox-dev:hostage rescue-01:none nightingale:none proxy:none breakwater:none | rescue-01 on the graybox, player 1.25 m from the hostage and facing it: recruit target none, phase op
10. crouched: 1.56 m/s, footstep loudness 4 (walk 4, slow-walk 1.6)
```

```js
// Run from the repo root at the reviewed commit:  node --input-type=module < appendix.mjs
// Reading it on stdin makes the relative imports resolve from the repo root. Nothing is written.
const { createGame } = await import('./src/game/createGame.js');
const { config } = await import('./src/config/index.js');
const { loadMission } = await import('./src/mission/loadMission.js');
const { createScriptedInput, step, run } = await import('./tests/helpers/headlessGame.js');

const flat = () => ({ id: 'flat', name: 'Flat', size: 200, playerSpawn: { x: 0, z: 0, yaw: 0 }, walls: [], buildings: [], boxes: [] });
const guard = (id, x, z, yaw) => ({ id, archetype: 'guard', position: { x, y: 0, z }, yaw });
function mission(enemySpawns) {            // the dev mission's objectives on an empty 200 m map
  return {
    ...loadMission('graybox-dev'), alertRules: [], enemySpawns,
    civilianSpawns: [{ id: 'hostage-1', role: 'hostage', position: { x: 30, y: 0, z: 30 }, behavior: 'cower' }],
    insertionPoints: [{ id: 'o', name: 'Origin', position: { x: 0, y: 0, z: 0 }, yaw: 0, exposure: 'high' }],
  };
}
function start(spawns) {
  const input = createScriptedInput();
  return { g: createGame({ map: flat(), mission: mission(spawns), input }), input };
}
function shoot(g, input, e) {
  const eye = g.aim().origin;
  g.player.yaw = Math.atan2(-(e.position.x - eye.x), -(e.position.z - eye.z));
  g.player.pitch = Math.atan2(1.2 - eye.y, Math.hypot(e.position.x - eye.x, e.position.z - eye.z));
  input.tap('fire');
  step(g);
}
const where = (g) => g.enemies.list.map(e => `${e.id}:${e.state}@(${e.position.x.toFixed(1)},${e.position.z.toFixed(1)})`).join(' ');

// 1. Idle at the default insertion of the real mission.
{
  const g = createGame({ mission: loadMission('graybox-dev'), input: createScriptedInput() });
  let barks = 0;
  let firstShot;
  g.events.on('guard-bark', () => barks++);
  g.events.on('enemy-shot', () => { firstShot ??= g.time; });
  let died;
  g.events.on('player-died', () => { died = g.time; });
  while (died === undefined && g.time < 60) step(g);
  console.log(`1. idle at the gate: died at ${died?.toFixed(1)} s, first guard shot at ${firstShot?.toFixed(1)} s, barks ${barks}`);
}
// 2. A lone guard, back turned, shot dead from 10 m and from 19 m.
for (const d of [10, 19]) {
  const { g, input } = start([guard('g1', 0, -d, 0)]);
  const order = [];
  const emit = g.events.emit;              // record events in the order they are emitted
  g.events.emit = (n, p) => {
    if (['shot-fired', 'unsuppressed-shot-reacted', 'alert-changed', 'actor-hit', 'entity-died'].includes(n)) order.push(n);
    return emit(n, p);
  };
  run(g, 1);
  shoot(g, input, g.enemies.list[0]);
  console.log(`2. lone guard at ${d} m: ${order.join(' -> ')} | alert ${g.missionRunner.alertLevel}`);
}
// 3. Two guards facing the player from 40 m.
{
  const { g, input } = start([guard('g1', 0, -40, Math.PI), guard('g2', 3, -40, Math.PI)]);
  let guardShots = 0;
  g.events.on('enemy-shot', () => guardShots++);
  run(g, 2);
  shoot(g, input, g.enemies.list[0]);
  run(g, 5);
  const witness = g.enemies.list[1].state;
  shoot(g, input, g.enemies.list[1]);
  run(g, 5);
  const s = g.missionRunner.stats;
  console.log(`3. 40 m: second guard after the first dies: ${witness} | guard shots ${guardShots} | kills ${s.kills} | peak alert ${s.peakAlert} | hp ${g.health.hp}`);
}
// 4. One footstep heard by one guard; the player is then moved out of sight (test manipulation).
{
  const { g, input } = start([guard('near', 0, -10, 0), guard('east', 40, -10, 0), guard('west', -40, -10, 0)]);
  g.player.pos.z = -3;
  input.hold('move-forward');
  while (g.enemies.list[0].state === 'idle') step(g);
  input.releaseAll();
  g.player.pos.z = 58;
  while (g.missionRunner.alertLevel === 'unaware' && g.time < 60) step(g);
  step(g);
  const east = g.enemies.list[1];
  const target = JSON.stringify(east.heardAt);
  g.events.emit('sound', { type: 'door-kick', loudness: config.audio.loudness['door-kick'], position: { x: 40, y: 1, z: -8 }, source: 'player' });
  console.log(`4. ${g.missionRunner.alertLevel} at ${g.time.toFixed(1)} s | ${where(g)} | east guard retargeted by a kick-loud noise 2 m away: ${JSON.stringify(east.heardAt) !== target}`);
  run(g, 40);
  console.log(`   40 s later: ${where(g)} | alert ${g.missionRunner.alertLevel}`);
}
// 5. Alarm on the real mission: one shot in the air inside the east breach, then the player is moved outside the walls.
{
  const input = createScriptedInput();
  const g = createGame({ mission: loadMission('graybox-dev'), input, insertionId: 'east' });
  g.player.pos.x = 21;
  g.player.pitch = 1.2;
  input.tap('fire');
  step(g);
  g.player.pos.x = 50;
  g.player.pos.z = 50;
  while (g.time < 90) step(g);
  console.log(`5. ${g.missionRunner.alertLevel} | ${where(g)}`);
}
// 6. A guard 34 m away sees the player for one tick; two more guards stand 60-70 m from the spot.
{
  const { g } = start([guard('watcher', 0, -34, Math.PI), guard('far1', 50, -40, 0), guard('far2', -55, -20, 0)]);
  step(g);
  g.player.pos.z = 58;
  step(g, 2);
  console.log(`6. ${g.missionRunner.alertLevel} at ${g.time.toFixed(2)} s | ${g.enemies.list.map(e => `${e.id}:${e.state}->(${e.heardAt?.x},${e.heardAt?.z})`).join(' ')}`);
}
// 7. The real mission from one step behind the spawn point: shoot the yard guard, then stand still for four minutes.
{
  const input = createScriptedInput();
  const g = createGame({ mission: loadMission('graybox-dev'), input });
  g.player.pos.z = 35.5;
  const yard = g.enemies.list.find(e => e.id === 'guard-yard');
  const range = Math.hypot(yard.position.x - g.player.pos.x, yard.position.z - g.player.pos.z);
  let guardShots = 0;
  let alerts = 0;
  g.events.on('enemy-shot', () => guardShots++);
  g.events.on('alert-changed', () => alerts++);
  shoot(g, input, yard);
  run(g, 240);
  console.log(`7. yard guard shot from ${range.toFixed(1)} m: alive ${yard.alive} | after 240 s: player ${g.state}, hp ${g.health.hp}, guard shots ${guardShots}, alert changes ${alerts}`);
}
// 8. Navigation cost on the graybox (machine-dependent; indicative only).
{
  const g = createGame({ mission: loadMission('graybox-dev'), input: createScriptedInput() });
  const time = (n, fn) => { const t = performance.now(); for (let i = 0; i < n; i++) fn(); return ((performance.now() - t) / n).toFixed(1); };
  g.nav.findPath({ x: 0, z: 34 }, { x: 12, z: 13.2 }, { snap: 1, openDoors: true });   // builds the grid
  const route = time(20, () => g.nav.findPath({ x: 0, z: 34 }, { x: 12, z: 13.2 }, { snap: 1, openDoors: true }));
  const none = time(5, () => g.nav.findPath({ x: 0, z: 34 }, { x: 12, z: 13.2 }, { snap: 1, openDoors: false }));
  console.log(`8. boxes ${g.world.boxes.length} | gate -> shed: ${route} ms per path | same goal with the shed door treated as a wall (no route): ${none} ms`);
}
// 9. Which registered rescue missions give their hostage the role the live runner needs?
{
  const roles = ['graybox-dev', 'rescue-01', 'nightingale', 'proxy', 'breakwater']
    .map(id => `${id}:${loadMission(id).civilianSpawns.find(c => c.id === 'hostage-1').role ?? 'none'}`);
  const m = loadMission('rescue-01');        // rescue-01 on the graybox map, by data only
  Object.assign(m, { mapId: 'graybox', enemySpawns: [] });
  m.civilianSpawns[0].position = { x: 6, y: 0, z: -9 };
  m.insertionPoints = [{ id: 'i', name: 'In the room', position: { x: 6, y: 0, z: -7.75 }, yaw: 0, exposure: 'low' }];
  const g = createGame({ mission: m, input: createScriptedInput() });
  step(g);
  console.log(`9. hostage role: ${roles.join(' ')} | rescue-01 on the graybox, player 1.25 m from the hostage and facing it: recruit target ${g.civilians.recruitTarget(g.player)?.id ?? 'none'}, phase ${g.missionRunner.phase}`);
}
// 10. Footstep loudness for a crouched walk at full pace.
{
  const input = createScriptedInput();
  const g = createGame({ map: flat(), input });
  const heard = [];
  g.events.on('sound', s => heard.push(s.loudness));
  input.tap('crouch');
  input.hold('move-forward');
  run(g, 4);
  console.log(`10. crouched: ${g.player.speed.toFixed(2)} m/s, footstep loudness ${heard[0]} (walk ${config.audio.loudness.footstep}, slow-walk ${config.audio.loudness.footstep * config.audio.slowWalkFootstepScale})`);
}
```
