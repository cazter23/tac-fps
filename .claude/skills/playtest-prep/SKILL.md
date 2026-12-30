---
name: playtest-prep
description: Use in tac-fps when a playable feature or milestone is ready for the owner to test, to write a short playtest checklist; and after the owner reports how a playtest went, to turn their rough feedback into structured notes the next agent can act on.
---

# Playtests: before and after

Tests prove the code does what the agent intended. Only playing shows whether it's fun and
matches the design. The owner is a busy person, so make playtests quick to run and easy to
learn from.

## Before: write the checklist

Produce a short checklist (aim for under 15 lines) with:

1. **How to start:** the exact command and URL (`npm run dev`, then which page), and any query
   string, only if `src/main.js` actually reads it (it reads none today).
2. **Useful debug keys:** god mode, state overlays, restart (check `src/main.js` and
   `config/controls.js` for the real bindings; don't guess).
3. **The route:** where to go and what to do, step by step, in plain words ("go through the
   south gate, turn left at house B...").
4. **What to watch for:** 3-5 questions tied to the design intent, not to the code. Read
   the relevant `docs/design/` file and `docs/design/target-experience.md` and ask about
   *feel*: "Did the escort back to the gate feel tense?", "Could you tell when a guard was
   starting to notice you?"
5. **Knobs:** the 2-4 config values most likely to need tuning, with their file, so the owner
   can tweak them live.

## After: record the feedback

When the owner reports back (often messy and short), summarize it in this format:

```
## YYYY-MM-DD — Playtest: <feature> (owner) — branch `<branch>`
- Felt good: ...
- Felt wrong: ... (quote the owner's words, then what you think it means)
- Bugs seen: ... (each with steps to reproduce if known)
- Tuning requests: ... (config file and value)
- Design questions raised: ... (for the director and owner, not to fix yourself)
- Next: what to change first.
```

Rules:

- Keep the owner's own words for anything about feel. Don't translate "boring" into a fix
  on your own.
- Bugs go to the matching agent through the `fix-bug` skill (reproduce first).
- Never change design intent based on a playtest without the owner's go-ahead. Put it under
  "Design questions raised."
