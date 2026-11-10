# 013 — Intel overlays on the briefing plan

**Status:** Ready. Isolated: only the briefing UI and intel display. Can run in parallel with the
006 merge and the mood pass. **Size:** small to medium. **Agent:** Codex on Sol.

## Why

Phase 2 of the plan: Nightingale is playable on its real map (task 004), and the briefing shows the
MapGraph floor plan. But the intel you buy doesn't appear on it yet. The design: what you buy is
what you see, and underworld intel can lie.

## Read first

`docs/design/progression-and-economy.md` (the four intel packages and faction intel character),
`docs/design/maps.md`, `docs/CONTRACTS.md` (IntelPackage, MapGraph, the plan shapes),
`src/progression/intel.js` (`buildBriefingIntel`: separate briefing disclosures and mission truth),
`src/mapgraph/` (`derivePlan`, `renderPlanSvg`), `src/ui/briefing.js`.

## Do

Plan mode first (under 15 lines). One commit per step.

1. **Overlays on the plan,** drawn from the *briefing* disclosures, never from the truth:
   - **floor plan** package: interior walls and doors. Without it, the plan shows only the outline
     of buildings and the perimeter (the way a satellite photo would).
   - **guards** package: the reported guard count, and marked positions where the disclosure
     includes them.
   - **patrols** package: patrol routes as dashed paths, plus radio check-in markers where known.
   - **objective** package: the objective's location (the hostage room, for example).
   - Insertion and extraction points are always shown.
   Per-floor: the overlays follow the briefing's floor selector.
2. **Lying intel shows exactly as given.** If underworld intel undercounts guards or gives a wrong
   floor plan, the briefing shows the wrong version, with nothing marking it as wrong.
3. **Debrief comparison:** after the mission, show the briefing plan and the true plan side by side
   or toggled, with the differences highlighted (guards that weren't reported, walls that were
   wrong). The debrief already compares packages with the truth in text; this makes it visual.
4. A legend, the night palette (match the desk hub's style), and no text baked into images.
5. Tests: what's drawn for each combination of packages, that lying intel draws the lie, and that
   nothing from the truth leaks into the briefing render.

## Design checks

- Buying nothing gives you the outline only; each package visibly adds its layer.
- Underworld intel that lies looks exactly as trustworthy as true intel, until the debrief.
- The debrief shows you what you didn't know.
