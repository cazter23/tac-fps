---
name: design-review
description: Use in tac-fps when asked to review a plan, a finished task, or another agent's code against the design — checks the design docs line by line, verifies every claim against real code, and surfaces design decisions an agent made on its own.
---

# Review work against the design

Tests passing only proves the code does what its author meant. This review checks whether it
does what **the design** means. The canonical design is `docs/design/*.md`; the data shapes are
in `docs/CONTRACTS.md`; recent decisions not yet folded into the design are in the decision log
in `docs/DIRECTION.md`.

## Steps

1. **Know what was asked.** Read the task brief or prompt and the agent's plan, if there was one.
2. **Read the relevant design.** The matching `docs/design/` topic file(s), the related
   CONTRACTS shapes, and the decision log in `docs/DIRECTION.md`.
3. **Read the real code.** Use `git diff main...<branch>` or the files themselves. Don't review
   from the agent's summary; summaries describe intent, and the code is what actually happens.
4. **Check, in this order:**
   1. **Design fidelity:** does each designed behaviour work the way the design says? Look
      hardest at mechanics that carry a pillar: mutual lethality, sound, slow CQB, incomplete
      information, and stealth as a layer.
   2. **Seams:** do events and data shapes match on both sides, producer and consumer, field by
      field? An event that's listened to but never emitted is a finding.
   3. **Agent-made design calls:** read the DEVLOG "Decisions I made" line and the plan's
      assumptions. List every one for the owner to approve or reverse.
   4. **Placeholders standing in for a decision:** e.g. a limit taken from mission difficulty
      where the design says it comes from gear. Fine for now, but it must be recorded.
   5. **Correctness:** real bugs, each with file:line and a concrete failing scenario.
5. **Verify every finding before you report it.** Quote design text only after finding it in
   the file (use grep). Cite code only after reading it. If you can't verify something, label
   it UNVERIFIED and say how to check it. Never invent a quote, a file, or a line number.

## Report format

- One-paragraph verdict: does it match the vision?
- Findings, most important first, each with what's wrong, the evidence (design line vs code
  line), and why it matters to the game, not just the code.
- Agent-made decisions to approve or reverse.
- What to watch for when the owner plays it.
- Skip praise and anything that checks out. Separate "wrong" from "not built yet, as expected."
