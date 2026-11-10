# tac-fps Playbook

The one-page-per-topic overview of the whole project: what the game is, what exists, what's
left, the plan, and exactly how to run the work. Written by the director on 2026-11-09.

The canonical design detail lives in `docs/design/`. Current director context lives in
`docs/DIRECTION.md`. This file is the map that ties them together. If they disagree, the
design docs and DIRECTION.md win, and this file should be updated.

---

# Part 1 — The game

## The pitch

A single-player, browser-based tactical shooter (Three.js). **Ghost Recon recon + Ready or Not
close-quarters + a Metal Gear-flavoured stealth layer.** You run a private military contractor
outfit that works outside the law. You take contracts from governments, corporations and
criminals, scout a target, plan an approach, then either ghost it or watch the plan collapse
into a lethal room-clearing fight. Stylized low-poly, night operations.

## The pillars (every decision serves one of these)

1. **Mutual lethality.** One or two hits kills anyone, including you. No bullet sponges,
   no power curve.
2. **Sound drives everything.** Footsteps, doors, gunshots and screams are heard. Noise is
   the main way you get caught.
3. **Slow, deliberate CQB.** Lean, slice the pie, crack doors. You walk by default and hold
   slow-walk (or crouch) to move quietly; nothing rewards speed.
4. **Incomplete information.** You never fully know what's in the next room. Intel helps, and
   sometimes it lies.

## Design philosophy

- **No power curve.** Progression gives options, information and access, never stronger
  stats. The real power curve is the player getting better.
- **Stealth is a layer, not a second game.** Ghosting and going loud are both valid. One alert
  dial serves both.
- **Behaviour, not health.** Enemy types differ in how they notice and react, not in how much
  damage they soak. The one exception is visible armor.
- **Fairness through readable warnings.** A guard never kills you without a readable warning
  first (awareness arcs and barks).
- **Morally gray, never villainous.** The game shows consequences and never lectures. No karma
  meter.
- **Missions are data.** Systems are shared; a mission is a map plus spawns plus objectives plus
  text.
- **Build in layers; each layer is a playable game.** Ambition is fine, as long as every step
  stands on its own.

## The world and structure

- **You:** an unnamed operator running a PMC from a desk. The debrief is an invoice.
- **Three factions:** Government (clean, reliable intel, milspec gear), Corporate (gray, tech
  gear), Underworld (dirty, best pay, exotic gear, unreliable intel). Trust is a number per
  faction. Government and Underworld oppose each other; Corporate is the flexible middle. You
  can't max all three. The natural leans: clean operator, mercenary, double dealer.
- **Trust changes everything around a contract:** which jobs appear, gear access, deposits,
  free intel, faction support (a sniper covering extraction, cameras disabled, a door left
  unlocked), and whether a low-trust criminal client shorts your pay.
- **Narrative without dialogue:** briefing text, environmental storytelling, intel pickups,
  one-way handler radio lines, and a news ticker. Over many contracts, recurring names reveal
  that the three factions are one machine and you're its tool. An intel archive (conspiracy
  board) collects the clues.
- **Content tiers:** (1) the faction system, (2) standalone missions with faction flavour, (3)
  multi-mission faction arcs with branching. Each tier is a complete game.

## A mission, start to finish

Briefing (buy intel, pick a loadout) → drone recon (tag guards, learn patrols and check-ins) →
insertion (pick an entry) → the op (stealth or CQB) → extraction (on Alarm, reinforcements
arrive and the tempo flips) → debrief (invoice, trust changes, codename).

## Systems at a glance

| Area | Design in brief |
|---|---|
| Stealth | A per-guard awareness meter (fills by distance, stance, cone edge, lean peek, light later), screen-edge arcs plus barks, a compound alert dial (Unaware / Suspicious / Alarm), alarm only via a call-in or a heard gunshot, takedowns (lethal or non-lethal), bodies found, radio check-ins, ghost bonuses |
| Enemies | Militia (sloppy, swarm), cartel (aggressive, shouts spread the alarm), private security (radio first, challenge before firing), soldiers (pairs, armored, disciplined). Visible armor only |
| Civilians | Witnesses: they scream (a scream makes the compound Suspicious). Killing one costs trust and pay. Hostages are escorted, make noise, and can be shot |
| Gear | Real-world guns, a five-slot gunsmith (optic, muzzle, underbarrel, magazine, stock), faction catalogs, discrete magazines, gadgets carried in multiples |
| Operator | Body slots, not stats: NVGs, tactical glasses (ammo/compass HUD), armor (consumable), rig (sets mags and gadget slots), belt, boots (noise), backpack. Every slot is a tradeoff |
| Economy | Money from contracts; sinks are gear, consumables, and intel (four packages, faction-flavoured accuracy). Failure keeps your gear but loses consumables and any exotics |
| Progression | Faction trust, faction-taught perks (2-3 equipped), outfit reputation (contract tiers), MGS-style codenames |
| Maps | Room graphs (data), with a validator enforcing two ways into every room. Environments: compounds, research facilities, warehouses, residential (multi-floor) |
| Hub | The operator's desk: a laptop (contracts), locker (gear), wall map (factions, news, intel archive), phone (handler notes), career board, safe (money). The room fills up as you progress |
| Art and audio | Code-built low-poly geometry, night lighting, NVG post-process, AI-generated hub art, synthesized Web Audio |

---

# Part 2 — Where it stands (2026-11-09)

## Built and working

- **The core feel (M0-M3):** movement, lean, crouch, vault, rifle and pistol with discrete mags
  and a fire selector, recoil, mutual lethality, guards with vision, hearing, patrols and A*
  pathing, hinged doors (slow open, kick), and a cowering civilian. The owner has judged
  movement and gunfeel good.
- **The logic layer (Codex):** event bus contracts, run stats, mission phases, objectives,
  scoring with ghost, strict-ghost and non-lethal bonuses, civilian penalties, faction trust,
  the contract board with terms and support, the four-package intel economy with lying
  intel, consumable economy and failure cost, codenames, perks and unlocks, loadout rules,
  recon tagging model, HUD, night vision, settings and rebinding, save versioning.
- **Stealth alert system:** the three tiers, decay, call-in tracking, mission `alertRules`
  consequences.
- **MapGraph:** the room-graph format, validator, derived walls, floor plans and SVG
  render, and Nightingale authored as a graph (basement hostage, two stair routes).
- **Synthesized audio:** the sound bank, positional playback, ambience, and an audition page.
- **Integration milestone (branch `integration`, not merged yet):** a playable graybox
  hostage rescue. Insertion choice, escorting the hostage (noisy, catches up, waits at doors),
  extraction, guards that respond to the alert level, reinforcements on Alarm, two weapons
  with a switch that cancels reloads, live settings, spatial audio. Checkpoints A and B
  done; **C is next** (one app: hub, deploy, mission, real debrief, settlement).

## Designed but not built

The awareness meter and barks, takedowns, bodies, check-ins, call-ins, archetypes beyond
militia, armor, civilian screams, the drone recon phase, the 3D builder for MapGraph
(multi-floor), the gear framework (operator slots, gunsmith, gadget use, more weapons, NVGs),
faction perks, reputation, the desk-scene hub, narrative fields (handler lines, intel pickups,
news), intel overlays on the briefing map, the other environments, and all real content.

## Not designed yet (brainstorm before building)

Drone risk (heard? spotted? shot down? battery?), contract-tier scaling (what makes a tier 4
contract harder than tier 1 beyond guard count; the player difficulty setting is designed: task
008), the ending (does a career build to a payoff?), and the world's
specifics (power players, recurring names, the conspiracy).

---

# Part 3 — The plan

Each phase ends with a playable result and an owner playtest. Don't start the next phase's
building until the last phase's playtest says it's fun.

| Phase | Work | Exit criteria |
|---|---|---|
| **0. Land integration** | Integration Checkpoint C; task 001 (install skills, commit director files); owner playtest | You can pick a contract in the hub, play the graybox rescue, and get a real invoice |
| **1. Stealth core** | 003 awareness meter + militia + arcs + barks + screams → takedowns and bodies → check-ins, call-ins, security challenge → cartel, security and soldier v1 tuning plus visible armor | The target-experience scene works on the graybox |
| **2. Nightingale for real** | Brainstorm drone risk → MapGraph 3D builder (multi-floor, stairs) → drone recon phase → intel overlays on the briefing map | Nightingale is playable start to finish on its real map |
| **3. Gear** | Operator slots (rig sets gadget slots), gunsmith, gadget use (flashbang, breaching charge, smoke), more weapons, armor and med kits (replacing the two-hit margin), NVGs | Two players can take the same mission with clearly different loadouts and play styles |
| **4. Hub and progression** | Desk-scene hub (with AI art), faction perks, reputation, news ticker, intel archive, codename display | The between-missions loop feels like running a business |
| **5. Look and feel** | The art pass: restyle the map builder's look (materials, trims, roofs, windows, props: crates, vehicles, generators), low-poly rigged characters with walk, aim and death animations (readable guards, civilians and hostages), rigged first-person arms with reload, switch and lean animations (replacing task 010's placeholder hands), lighting and fog pass, flashlights, NVG polish | A screenshot of Nightingale at night looks like a game, not a prototype; guards and civilians read at a glance |
| **6. Content** | Brainstorm contract-tier scaling → Proxy (research facility), Ledger (warehouse), Lullaby (residential) plus narrative fields; more tier-2 missions | Around eight standalone contracts across four environments |
| **7. The long game** | World specifics, the ending, tier-3 faction arcs, soldiers v2 | Optional; the game is complete without it |

**The art pass is split in three** (owner decision 2026-11-09): a **mood pass** right after phase
2's branches merge (task 011: night lighting, materials, props, flashlights, NVG), **characters and
first-person arms** after the awareness meter (task 003), and **environment kits** with content.

**Two visual pieces come early**, because they're cheap and nothing will change under them:
real gun models (task 009, any time after integration lands) and the hub art (generated with
Gemini before its subscription ends around 2026-11-13; prompts in `docs/art/hub-art-prompts.md`).

**Art direction:** stylized low-poly at night, not realism. Mood comes from lighting, fog,
flashlight cones and NVG, not detail. Sources are code geometry plus free CC0 models (rules in
`docs/ASSETS.md`); the budget is $0.

Rough pace: the agents write code fast, so the real limit is your playtesting and tuning.
Budget playtest time per phase, especially phase 1 (each archetype needs its own tuning
rounds).

---

# Part 4 — How to run the work

## Who's on the team

| Who | Role | Until |
|---|---|---|
| **You** | Owner and final say on design; playtester; you run the agents | — |
| **Director chat** (Claude, in the Claude app) | Design partner, writes the briefs, reviews plans and code against the design, keeps DIRECTION.md | Rotate chats as needed |
| **Claude Code** | Main builder; owns the whole repo after Codex expires | Ongoing (Max plan, shared with mall-zombies) |
| **Codex** (Sol) | Builder while the subscription lasts | ~2026-11-12 |
| **Gemini** (Argon) | Hub art (image generation), mechanical audits (always verify them), possibly the MapGraph 3D builder | ~2026-11-13 |

After the 12th and 13th: Claude Code only. Drop the lane split; every task is a vertical slice
(logic + 3D + UI, playable when done). At most two parallel sessions.

## The core loop (do this for every piece of work)

1. **Decide (director chat).** Brainstorm or settle the design. Approved decisions get recorded
   (DIRECTION.md decision log or a brainstorm session file).
2. **Brief (director).** The director writes `docs/tasks/NNN-name.md` with the steps, design
   checks, and out-of-scope list.
3. **Run (you).** Fresh agent session: "Read docs/tasks/NNN-name.md and do it."
4. **Plan check.** For large or design-heavy tasks, the agent shows a plan first. Paste it to
   the director chat. Skip this for small, pure-logic tasks with clear contracts.
5. **Build (agent).** It commits step by step and uses the skills.
6. **Review (director).** Tell the director "task NNN is done." It reads the code and DEVLOG
   itself and reports drift and any agent-made design calls.
7. **Playtest (you).** Use the agent's playtest checklist (`playtest-prep` skill). Report back
   in plain words; the agent files it.
8. **Log.** The DEVLOG gets the agent's entry; the director moves decisions from "decided"
   to "built" in DIRECTION.md and marks the task done in `docs/tasks/README.md`.

## When to go where

| Situation | Go to |
|---|---|
| A new idea, a design question, "is this a good idea?", a scope worry | Director chat |
| A task brief exists and is ready | Agent, with the one-line command |
| An agent's plan for a big task | Director chat, then approve it in the agent |
| An agent says it's finished | Director chat for review, then you playtest |
| A bug you found while playing | Agent: "use the fix-bug skill: <what happened>". Director only if it might be a design problem |
| A feel problem ("too slow", "not tense") | Director chat: it's design, then a tuning brief |
| An agent stuck or looping (two failed attempts) | Stop it. Bring its write-up to the director chat |
| Git or worktree trouble | Agent with the `integrate-branch` skill |
| An outside audit or review | Director chat to verify it first, never straight to a builder |

## Models and reasoning effort

| Work | Claude Code | Codex (until ~11-12) | Effort |
|---|---|---|---|
| Planning a milestone or big task, architecture | Fable 5.2 | Sol | High |
| Hard, long-horizon builds (e.g. the MapGraph 3D builder) | Fable 5.2 | Sol | High |
| Building a clear, planned task | Sonnet | Sol | Medium |
| Middle ground: planning or building when saving Fable usage | Opus 5.5 | Sol | High |
| Small mechanical work (renames, docs, moving files, task 001) | Sonnet or Haiku | Terra | Low |
| A nasty bug the builder couldn't fix | Fable 5.2 | Sol | High |
| Reviewing code | Director chat | — | High |
| Director chat | Fable 5.2 (Opus 5.5 if saving Fable usage) | — | High |

Fable 5.2 launched 2026-11-09. Anthropic's benchmarks put it ahead of Opus 5.5 on agentic
coding, and at High effort it roughly matches Opus 5.5 at about half the cost per task.

Rule of thumb: plan and solve hard problems with Fable, build clear plans with Sonnet, and
escalate only when actually stuck. **Set effort explicitly:** the default in Claude Code and
the apps is Medium, so use High for planning, hard bugs and reviews. Your Max allowance is
shared with mall-zombies; watch the usage meter for the first few days on Fable.

## Skills (in `.claude/skills/` once task 001 runs)

| Skill | Used by | When |
|---|---|---|
| `integrate-branch` | Agents | Merging a task branch into main; whenever main is "already checked out" |
| `session-handoff` | Agents | The end of every session: verify, commit, refresh docs, DEVLOG entry, tell you how to try it |
| `fix-bug` | Agents | Any bug, playtest problem, or review finding: reproduce with a failing test first |
| `playtest-prep` | Agents | Before you playtest (checklist) and after (filing your feedback) |
| `design-review` | Director, or an agent reviewing another's work | Reviews against the design |

Also available: `frontend-design` (use it for the desk-scene hub), `skill-creator` (making new
skills). Make a new skill when you notice the same multi-step instruction going into prompts
a third time. The next likely one is `add-mission` (phase 5).

## Director chats: starting, rotating, handing off

- **Start a fresh director chat with:** "You're the director for tac-fps. Read
  docs/DIRECTION.md, docs/PLAYBOOK.md, docs/design/, docs/MILESTONES.md and the newest DEVLOG
  entries, then tell me where we stand." If its summary matches what you know, it's caught up.
- **Rotate** after a phase or milestone lands, or sooner if the director re-asks settled
  things, contradicts an earlier decision, or loses track of open items.
- **Before rotating,** ask the current director to update DIRECTION.md (and this playbook if
  the process changed). Write the handoff while the old chat still has full context.
- The director writes new files only (briefs, director docs, brainstorm files). It never
  edits tracked code or docs, and it can't write into `.claude/`.

## Parallel work rules

- One worktree and branch per session; never switch branches in the main folder.
- At most two parallel sessions (three only for clearly separate areas). Stagger them so they
  don't finish together.
- Only one session at a time may change the save-profile version.
- Merge into main one session at a time, using `integrate-branch`.

## Never do

- Weaken or delete a test to make something pass.
- Hand an unverified audit to a builder (the Gemini audit invented files and design text).
- "Fix" a bug nobody has reproduced.
- Run `git reset --hard`, `git checkout --`, `git clean`, or a bare `git stash` on work you
  didn't create.
- Build the next system before playtesting the last one.
- Let an agent change design intent. It can flag questions; you decide.

## Your own habits

- **Playtest every phase.** That's the biggest lever on quality, and the only thing no agent
  can do for you.
- Report feel in your own words; don't pre-translate it into fixes.
- When an agent finishes, say "task NNN is done" to the director rather than summarizing it.
- If a session went somewhere unexpected, tell the director. It updates the plan.
