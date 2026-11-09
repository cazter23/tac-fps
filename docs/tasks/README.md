# Task briefs

Each file here is a ready-to-run brief for a coding agent, written by the director. To run one,
open a fresh agent session in the repo and say:

> Read docs/tasks/<file> and do it.

Rules for agents:
- Read the whole brief first, then the files its "Read first" section lists.
- Every brief has **Design checks**: behaviours the finished work must show. Test against them
  yourself; a reviewer will.
- Use the repo skills in `.claude/skills/`: `integrate-branch`, `session-handoff`, `fix-bug`,
  `playtest-prep`, `design-review` (until they're installed, read them in
  `docs/skills-staging/`).
- When a task is finished and merged, change its status line to `Done (YYYY-MM-DD)`. Don't
  delete briefs; they're the record of what each agent was asked to do.

| # | Task | Status | Depends on |
|---|---|---|---|
| 001 | Install the repo skills | Ready | nothing |
| 002 | Integration Checkpoint A fixes | Done (2026-11-09, applied in the integration session before Checkpoint B) | Checkpoint A |
| 003 | Awareness meter, militia archetype, arcs, barks, screams | Waiting | Integration milestone merged (Checkpoint C) |
| 004 | MapGraph to 3D builder; Nightingale playable (Fable 5.2, High) | Waiting | Integration milestone merged (Checkpoint C); can run alongside 006 and 003 |
| 005 | Checkpoint C additions from the philosophy review | Ready (send to the integration session) | Checkpoint B |
| 006 | Detection and alert fixes (call-in on gunshot, shot reactions, alert response by distance, crouch noise, collateral) | Waiting | Integration milestone merged; runs right before 003 |
| 007 | Scoring cleanup: remove speed and accuracy bonuses | Waiting | Integration milestone merged; can run alongside 006 |

Run order after integration lands: 007 and 004 can start right away; 006, then 003, in sequence.
