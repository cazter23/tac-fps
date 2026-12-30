# Setting and factions

## Setting and identity

**You run a private military contractor outfit that works outside the law.**

- Hired by anyone: governments, corporations, private clients. No allegiance.
- Morally ambiguous by design. Some ops you're clearly the good guys (hostage rescue for a
  government). Some are gray (corporate espionage extraction). Some are a bit reprehensible
  (the player knows they're on the wrong side and does the job anyway).
- The player sees what the job is in the briefing and decides whether to take it.
  Consequences come from the mission itself. There is no karma meter.
- Civilians are witnesses and complications. Killing one is bad for business through score and
  reputation penalties.
- The operator's desk is your outfit's base, with a contract board and armory.
  Progression builds the business and its reputation.
- Keep the tone professional. Present the debrief as an invoice.

## Clean and dirty work

- Clean ops: government-backed, legitimate extractions, aid worker rescues. Lower pay, but
  reliable intel and trustworthy clients.
- Dirty ops: cartel work, corporate espionage, recovering evidence before police. Higher pay,
  but sketchy intel (the briefing lies — "four guards" is eight, the exit is blocked). Harder
  because your employer doesn't care if you come back.
- The worst jobs make you uncomfortable, not disgusted. Recovering a laptop for a cartel is the
  line. Assassinating a whistleblower is past it. The player is morally gray, not a villain.

## Factions

Three broad categories for the reputation system. Named clients per mission for flavor, but
trust tracks against the category.

- **Government** — national agencies, military, law enforcement, NGOs. Clean work, reliable
  intel, access to military-grade gear and official support.
- **Corporate** — pharma, tech, defense contractors, private interests. Gray work, good pay,
  access to cutting-edge tech and prototype equipment.
- **Underworld** — cartels, crime syndicates, black market operators, fixers. Dirty work, best
  pay, access to illegal/exotic weapons and black market gear. Unreliable intel.

### How trust works
- Completing a mission adjusts trust based on the client's faction and how clean the op was.
  Each civilian killed costs the client 10 trust, capped at 30 per job. This replaces
  the client's gain on success and adds to its normal loss on failure. Government
  loses an extra 5 trust per civilian, capped at 15 per job, regardless of who hired you.
- Trust gates which contracts appear on the board and which gear is available.
- High government trust = better briefings with real floor plans, guard schedules, confirmed
  locations. High underworld trust = suppressors, exotic weapons, experimental gear.
- You can't max all three. Any two can coexist at decent trust, but all three high is impossible.
  Government and underworld are in direct tension. Corporate is the flexible middle — they
  sometimes want clean work, sometimes dirty, so they don't conflict as sharply with either side.
  But lean too far underworld and corps worry about heat; too far government and they worry you'll
  report their gray jobs. Three natural playstyle leans emerge:
    - **Government + Corporate** — the clean operator. Military-grade + cutting-edge tech.
    - **Corporate + Underworld** — the mercenary. Best gear variety, morally flexible.
    - **Government + Underworld** — the double dealer. Hardest to maintain, most interesting.
- Track trust as one number per faction category.

## Content tiers

1. **Tier 1 — the system.** Three faction categories, trust numbers, gating logic for contracts
   and gear. Pure logic, testable, a couple of sessions. Build this first.
2. **Tier 2 — standalone missions with faction flavor.** Individual ops with a named client, a
   briefing with personality, and trust consequences. Each stands alone. "Ashford Pharmaceuticals
   wants a researcher extracted" is a complete story in one mission. This is the bread-and-butter
   content. The game is playable and good at this tier.
3. **Tier 3 — faction arcs.** Multi-mission sequences for one client/faction where choices carry
   forward. The cartel gives you a small job, then a bigger one, then one that crosses a line.
   What you do determines what comes next. This is the branching narrative — the most expensive
   content to write, added one arc at a time on top of tier 2.

Each tier is a complete, playable game. Tier 3 is what makes it great, but tiers 1+2 are already
good. Don't build tier 3 before tier 2 has enough standalone missions to feel like a full game.

The operations preview rotates a seeded contract board gated by tier and client trust.
Its simulated debrief applies faction consequences to the saved profile.

See [Progression and economy](progression-and-economy.md),
[narrative and sample missions](narrative.md), and
[the ContractOffer type](../../src/types/progression.ts).
