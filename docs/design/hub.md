# The operator's desk

Flat screens that feel like a place. The player sits at a PMC operator's desk. Everything
between missions is accessed from this one scene through six clickable elements.

1. **Laptop — contract board.** Available jobs filtered by rep tier and trust. Shows client,
   faction, mission type, environment, difficulty, base pay, and intel quality. Contracts rotate.
   A declined offer may disappear for good. Dirty jobs sit next to clean ones.
2. **Locker — loadout & armory.** Weapons mounted, attachments in drawers, consumable gadgets
   on a shelf. The gunsmith lives here. Locked items visible but greyed with requirements.
   Gets fuller as you progress.
3. **Wall map — faction standings & world state.** Pins and string show standings visually.
   The news ticker reports the consequences of past jobs. The intel archive lives here too.
4. **Phone — handler notes.** One or two lines between missions. "The Meridian people are
   asking about you again." Faction state drives the notes.
5. **Board — career.** Codename, reputation tier, mission history, career stats. The pattern
   of who you've become.
6. **Safe — finances.** Balance, recent payouts, expenses. Reinforces the PMC-as-business
   fantasy.

**Room evolves with progression.** The bare early desk gains photos and gear, then becomes fully
kitted. Swap the background art at reputation thresholds.

**Ambient mood.** Keep music off or very low. Use fan hum, distant traffic, and rain. Contrast with
tense missions makes the hub feel like decompression.

## Current implementation

The operations room plays synthesized ambience and rotates a seeded board gated
by tier and faction trust. Players can buy intel, choose an insertion and
loadout for Graybox Rescue, and return from the game page to a real invoice.
Settlement saves credits, trust, inventory and career changes. The simulated
board is available in development with its own profile. The illustrated desk,
hotspots, news, intel archive, and dedicated career and finance views are planned.

See [Contract](../CONTRACTS.md#contract), [progression and economy](progression-and-economy.md),
and [narrative](narrative.md).
