# Working With Coding Agents (a practical guide)

You're newer to driving coding agents than to coding itself. This is the stuff that makes
the difference between an agent that helps and an agent that digs you a hole. None of it
is about this game specifically — it's about the workflow.

## Fresh chats — the most important habit

**Start a fresh chat for each milestone or sizable task.** Don't let one conversation run
for hours. Agents get worse as the context fills with old back-and-forth ("context rot").
A fresh chat with good docs is sharper than a long chat that "knows everything."

The docs are what make fresh chats cheap. The first message of any new chat is basically:

> Read CLAUDE.md and docs/, then read docs/DEVLOG.md for where we left off. Today we're
> doing [task].

Both agents wake up fully caught-up because the knowledge lives in files, not in the
conversation. That's the whole point of writing the docs down.

## Knowing what both agents are doing

Two things, together:
- **Git commits** — small, frequent, with clear messages. This is the precise record.
  `git log --oneline` tells you exactly what changed.
- **DEVLOG.md** — the human-readable story. Every session, each agent appends a short
  entry: date, which agent, what I did, what's next, what's half-finished. *Tell the agent
  to update it at the end of a session.* When you open tomorrow's fresh chat, you (and the
  agent) read DEVLOG and know the state in 20 seconds.

## Which agent, which model, when

- **Codex (OpenAI):** your sub runs out in 4 days and you have 2 resets — so **burn it
  this week** on its lane (UI screens + pure-logic modules; see MILESTONES.md). That work
  is self-contained and testable, so it's safe to let Codex run hard on it in parallel.
- **Claude Code (Max sub):** your long game. Use it for the 3D core — the feel work that
  needs hands-on iteration.
- **Opus vs Sonnet:** Opus for *planning* a milestone and for *nasty bugs* that need real
  reasoning. Sonnet for *grinding implementation* once the plan is clear — it's faster and
  cheaper and perfectly good at executing a well-specified task. A common rhythm: one Opus
  chat to plan + scaffold the milestone, then Sonnet chats to build out the pieces.

## Testing — do it right so it doesn't get tedious

Last project, tests saved you early and got tedious later. The reason tests get tedious is
almost always **testing the wrong layer.**

- **Test the logic.** The sound model, objective transitions, progression/unlock rules,
  damage math. These have *right answers* and they stay stable. The architecture (the
  headless `game/` core) exists specifically so this is testable without a browser.
- **Do NOT unit-test feel or rendering.** You can't unit-test whether checking a corner
  feels good, or whether recoil looks right. You test that by *playing*. Trying to pin
  those down in tests is exactly what makes testing feel like a chore.
- **A forcing function worth copying from mall-zombies:** a test that fails if a new file
  in `src/` isn't described in the docs. It keeps the docs from rotting as the code grows.

So: tests live mostly in Codex's lane (pure logic), where they're cheap and valuable.
Claude's lane (3D feel) is validated by you playing the build.

## Skills — not yet

Skills (reusable instruction bundles) can help a lot, but for now a solid `CLAUDE.md` plus
maybe a slash command or two beats setting up real skills. Get the project into a rhythm
first; add skills once you notice yourself repeating the same multi-step instructions to
the agent. Don't let skill-setup become procrastination from building.

## Windows gotchas (these cost real time on mall-zombies)

- **Don't write files via bash heredocs.** Complicated shell quoting fails on Windows.
  Have the agent use its file-writing tools, not `cat <<EOF`.
- **Line endings are mixed (CRLF/LF).** An edit script must preserve each file's existing
  endings rather than rewriting them.
- **Browser checks:** build first, then preview the built output; a hidden/background pane
  can show stale frames (grab two), and its frame-times are meaningless for performance.

## The meta-rule

Build in small steps. Do the step that was asked, test it, say how to try it — then stop.
The failure mode for a vibe-coded project isn't moving too slow; it's a pile of
half-finished systems wrapped around a core that was never made fun. Protect the core.
