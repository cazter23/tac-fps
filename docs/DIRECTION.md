# Direction — the director's handoff file

Owned by the director (a Claude chat working with the project owner). Coding agents may read
this for context but **must not edit it**. A fresh director chat starts by reading, in order:
this file, `docs/design/` (the canonical design), `docs/MILESTONES.md`, and the newest
`docs/DEVLOG.md` entries.

Last updated: 2026-11-09 evening. The integration milestone (Checkpoints A-C plus task 005) is merged
to main; tasks 001 and 005 are done; 004, 006, 007 and 009 are ready.

---

## The director's role

- **Design partner.** Brainstorm with the owner as a thinking partner: contribute ideas, take
  positions, push back. Don't just ask questions. Lock decisions only when the owner approves.
- **Writes the briefs.** Turn decisions into prompts for the coding agents.
- **Reviews against the vision.** Read the code and plans that come back and compare them to
  the design, not just "do the tests pass." Tests prove the code does what the agent intended,
  not what we intended. Pull out agents' self-made design calls (DEVLOG "decisions" and
  "ambiguities") for the owner to approve or reverse.
- **Does not build.** The director never edits code, tests, config or agent-owned docs. On
  2026-11-08 an out-of-band write clobbered a doc. Since 2026-11-09 the director **commits its own
  files** (DIRECTION, PLAYBOOK, brainstorm files, docs/tasks/, docs/art/) directly on main, in
  the main folder, as soon as it writes them, so they never sit uncommitted. It never touches
  other files in those commits, and it never commits while an agent is working in the main folder.
- **One director at a time.** On 2026-11-09 a second director chat wrote task 009 and the hub art
  prompts in parallel. They were good and were kept, but two directors writing at once is how
  decisions diverge: keep one director chat active.

## How the owner and director work

- The owner is a novice coder who vibe codes. Keep answers direct and conversational. Explain
  git and tooling plainly when needed.
- When a task comes back, the owner names it, and the director reads the code and DEVLOG
  itself rather than relying on a summary.
- Brainstorm results are recorded only once approved (not while spitballing).
- Scope discipline: ambitious design is fine; build in layers where each layer is playable.

## Process rules learned the hard way

- **Parallel sessions:** one worktree and branch per session, never switch branches in the
  main folder, only one session in flight may bump the profile save version, each session
  merges `main` into its branch right before its own final merge, and DEVLOG entries are
  written last.
- **Stale worktree holding `main`:** run `git worktree list`; prune if the folder is gone;
  detach if it's clean; ask if it has changes. Never run prune from the director's remote shell:
  the Codex worktree folders look missing from there and prune would cut off running sessions.
- **Unverified bugs:** reproduce with a failing test first; fix only if it fails.
- **External audits must be verified before they're forwarded.** The 2026-11-09 Gemini audit was
  accurate at cross-referencing code but invented design quotes, files and gadgets. Never
  hand an unverified audit to a builder.
- **Tests never get weakened or deleted to pass.**

## Agent roster (as of 2026-11-09)

| Agent | Use | Expires / limits |
|---|---|---|
| Codex (GPT-5.6 Sol) | Heavy lifting while it lasts; currently doing the integration milestone (crossing into the 3D lane, by explicit permission) | Subscription ends ~2026-11-12 |
| Claude Code | Long-term owner of the whole repo after Codex expires. Opus to plan, Sonnet to build | Max plan shared with the mall-zombies project |
| Gemini 4 Argon | Good: mechanical code cross-referencing, image generation (hub art). Bad: citing documents. Candidate: the MapGraph to 3D builder (long-horizon) | Subscription ends ~2026-11-13 |

When Claude takes over: its first job is to read the integration DEVLOG entries (every 3D file
Codex changed and why), and the lane sections in AGENTS.md/CLAUDE.md need loosening.

## Decision log (made in director chats; fold into docs/design when an agent next touches the area)

Already reflected in code or docs:
- Underworld payout risk applies at trust ≤ 50, so new players meet it. Corporate intel is
  accurate at high trust.
- Intel is four separately bought packages (guards, patrols, floor plan, objective); rolls are
  frozen at purchase.
- Consumables can be carried in multiples, limited by stock and slots.
- Ghost = peak alert below Alarm (25% of base pay); strictGhost = stayed Unaware (40%, replaces
  ghost); non-lethal = 15%, needs ≥1 non-lethal takedown and no kills except designated targets.
  A ghost run with zero takedowns doesn't earn non-lethal.
- Civilian kills cost client trust (more with government) and a per-civilian pay penalty.
- The perk flag is `peekStyle`; quick-peek and steady-peek are mutually exclusive.
- An escorted hostage makes footstep noise (1.5x the player's), matching the player's pace.
- Guard bullets can hit the hostage.

Decided, not yet built:
- **A weapon switch cancels an active reload** (the partial mag returns to the pouch). Checkpoint B.
- **Number keys 1-4 are reserved for gadget quick-use**; weapon switch is V.
- **Guards must respond to the alert level.** Suspicious: search around the cause.
  Alarm: guards and reinforcements converge on the player's last known position. Sent as a fix
  before Checkpoint B.
- **Hostage catch-up:** hurries when far behind (capped), louder footsteps while hurrying; must
  wait at shut doors rather than push.
- **Guards should notice an escorted hostage**, via the awareness meter in the stealth milestone.
- **Gadget slots move from mission difficulty to the chest rig** when the gear framework lands.
- **Perks move into faction catalogs** (taught as trust grows, 2-3 equipped).
- **Armor/med kits replace the player's two-hit margin rather than stack on it**, to protect
  mutual lethality.
- **The floor-plan intel package should show the MapGraph top-down plan** in the briefing.

From the philosophy review (`docs/reviews/philosophy-review-2026-11.md` on branch `review`,
director-verified), approved 2026-11-09, briefed as tasks 005, 006 and 007:
- Ghost = never reached Alarm, kills allowed (the assassin style). Non-lethal bonus rewards not killing.
- Being shot at gets a reaction (nearby impact, or seeing an ally drop). Gunshots carry well
  beyond guard sight (~60 m to start).
- Alert response by distance: Suspicious moves only nearby guards; everyone keeps hearing;
  guards return to posts; Alarm sends the nearest few, others hold near the objective,
  reinforcements hunt; no stacking; last-known position ages out.
- A heard gunshot starts a 1-2 s interruptible call-in, never an instant Alarm.
- Walking stays the default pace with slow-walk held; crouch-walk is quieter than walking.
- No speed or accuracy bonuses; both are shown on the debrief, not paid.
- Perk rule: a number may change only as a tradeoff or in a scarce perk slot; never damage,
  health, armor or detection immunity.
- "Two ways in" is a validation error with a per-room justified opt-out.
- Spawns belong to missions; maps hold geometry and named anchors.
- A glimpse makes the compound Suspicious only if awareness passed the "who's there?" level.
- Guard bullets can kill civilians; recorded as collateral, which doesn't cost the player
  trust or pay.
- Checkpoint C uses two pages (hub, game) handing off through saved data.
- Guard state colours stay until task 003, then become debug-only.

From the owner's first real playtest (2026-11-09): he died "out of nowhere" to Alarm
reinforcements spawning 19 m from the hostage room, and found the game very hard. Added to task
006: handler radio lines (Suspicious, Alarm, reinforcements incoming), reinforcements spawning
outside the compound, a death recap, and guards and civilians that are readable at a glance.
Approved difficulty design (brainstorm-session-2, task 008): hard but fair, learning by
retrying, deterministic missions per contract, instant restarts, bought intel kept on retry,
Recruit/Professional/Elite never changing lethality. Director calls pending owner confirmation:
dying is retryable with no trust hit (only objective failure or abandoning fails a contract);
Elite pays a bonus. **Don't judge difficulty again until 003 and 006 land**; today's
hardness comes mostly from missing systems.

Visuals (2026-11-09): a "Look and feel" phase was added to the playbook plan (phase 5, after hub
and before content): restyle the builder's look, rigged low-poly characters with animations,
lighting, flashlights, NVG. Early pieces: task 009 (CC0 gun models via the existing asset
pipeline) and hub art made by the owner with Gemini before ~2026-11-13
(`docs/art/hub-art-prompts.md`).

## Open threads

- Integration milestone: **done and merged to main** (graybox rescue playable from the hub with a
  real invoice). The main folder `C:\Users\User\Projects\tac-fps` was on the stale `core`
  branch until 2026-11-09 evening; it's on `main` now. Play from there.
- The director hasn't yet reviewed Checkpoint C and task 005 against the design. Do that next.
- Owner's Checkpoint A playtest: is the escort tense, does Alarm show on an unsuppressed shot,
  is the 4 m extraction radius right?
- **Briefs now live in `docs/tasks/`** (numbered, with design checks; the README has the
  index). 001 install skills, 002 Checkpoint A fixes, 003 awareness meter. Write new
  briefs there, not in chat.
- **Repo skills** are written and staged in `docs/skills-staging/` (the director can't write to
  `.claude/`). Task 001 installs them.
- Brainstorm session 2 (2026-11-09, `docs/brainstorm-session-2.md`): enemy archetypes
  (militia, cartel, security, soldier), behaviour not health, visible armor (default on
  soldiers, per-spawn override), soldiers v1 now and coordinated tactics later, always-on
  awareness arcs plus barks, civilians scream (a scream makes the compound Suspicious). Task 003
  folds it into docs/design.
- Not yet brainstormed: **drone risk** (can it be heard, spotted or shot down;
  battery?), **difficulty design** (what makes tier 4 harder beyond guard count), **the ending**
  (does a career build toward the conspiracy payoff?). Also the world's specifics (power
  players, recurring names).

## What's next (rough order)

1. Finish integration (B, C).
2. Stealth milestone: awareness meter first (replaces the fixed 0.4 s reaction, adds barks + HUD
   cue), then takedowns/bodies, check-ins and call-ins.
3. MapGraph to 3D builder (multi-floor, stairs, upper-floor doors) so Nightingale is playable.
4. Drone recon phase.
5. Gear framework (operator slots, gunsmith, gadget use).
6. Desk-scene hub (Gemini can generate the room art).
7. Content: Nightingale first, then Proxy, Ledger, Lullaby; narrative fields (handler lines,
   intel pickups, news).

## Updating this file

The director updates this at the end of each session and before rotating to a fresh chat:
move "decided, not built" items to "reflected" once verified in code, refresh open threads, and
bump the date. Commit it on its own (`git add docs/DIRECTION.md` and commit), so it never sits
uncommitted in a working tree another session might reset.
