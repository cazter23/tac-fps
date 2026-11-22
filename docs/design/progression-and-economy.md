# Progression and economy

## Core principle

**Mutual lethality means no power curve.** Progression gives you options, information, and
access. The actual power curve is the player getting better. Hour-forty you clears a compound
that hour-one you couldn't, with the same rifle. The current rifle kills a guard in one hit.
The basic pistol takes two, and a guard takes two hits to kill the player. Preserve that live
baseline. The approved gear design adds limited, paid hit protection through armor and medical kits.

## Four axes of progression

### Money

Contracts pay out through the debrief invoice. The performance award pays 200 credits
for success plus a 100-credit clean bonus when no civilians were killed. Elapsed time
and accuracy appear in the run statistics only. On success, each civilian killed
adds 15% of base pay to the itemized casualty deduction, capped at the unpaid balance
to protect the deposit. Separate [stealth bonuses](stealth.md#current-implementation)
reward staying below Alarm and qualifying non-lethal takedowns. Guard kills do not
affect ghost eligibility.
Money drains through the following purchases.

- **Weapons & attachments** — permanent unlocks once bought.
- **Consumable gadgets** — buy stock and choose how many units to carry. Each unit uses one
  gadget slot and its equipment cost. The preview allows one, two, and three slots in tiers
  1, 2, and 3 respectively. Permanent and exotic items each have a limit of one per loadout.
- **Purchasable intel** — buy any subset of guard count, patrol schedules and radio check-ins,
  floor plan, and objective location. Prices vary by faction. Every high-trust client includes
  all four packages, and Nightingale includes them at any trust level. A purchased packet
  stays available until that contract settles, even after a reload.
- **Intel quality** — Government reports are accurate. Corporate can undercount guards below
  high trust and gives accurate reports at high trust. Underworld intel is cheaper, and its
  guard count and floor plan can each be wrong. Each purchase freezes its own seeded roll.
  Patrol schedules can be bought on their own. If the briefing also has a guard count, it
  only shows patrols for the guards covered by that count. Debrief compares acquired packages
  with actual conditions.

### Faction trust

Government, Corporate, and Underworld trust gate the contract board and gear catalogs.
Trust also changes the terms and quality of an offer.

- **High trust:** at 75 trust, offers include a deposit, all intel packages, and any authored
  faction support.
- **Below high trust:** payment on delivery. An Underworld client at 50 trust or below may
  short the base payout or withhold the clean bonus. This includes the starting trust of 40.
  The offer's seeded terms determine whether a deduction applies at settlement.
- **Faction support** (high trust, per faction):
  - Government: sniper covering extraction, QRF on standby (faster reinforcement timer for you)
  - Corporate: cameras disabled for X seconds, electronic locks pre-bypassed, target location
    confirmed
  - Underworld: inside man leaves a door unlocked, guard schedule leaked, escape vehicle staged
  - Represent support as modifiers on mission data, such as a timer, a removed lock,
    or a damage zone during extraction.

### Faction perks

Each faction teaches you tradecraft as trust grows. Equip 2–3 perks in the mission loadout.

- **Government:** breath control (steadier aim), breaching discipline (kicks stun longer),
  tactical awareness (longer tag duration from drone)
- **Corporate:** faster electronic lockpick, drone battery efficiency, enhanced thermal optic
  range
- **Underworld:** faster takedowns, quieter movement on hard floors, improvised suppressors
  last longer

Each perk changes a particular option or tradecraft decision. The perk list reflects the kind
of operator you become.

### Reputation

One outfit-level number: total contracts weighted by how clean they ran. Unlocks contract tiers
(difficulty levels). Display it as a business metric.

**Codename system (from MGS).** Career stats aggregate ghost clears, alert, lethal and
non-lethal actions, and civilian casualties. Three ghost clears earn “the Phantom.”
Three alert-rated runs that were all loud earn “the Hurricane.” An earned title changes
only when a higher-priority title qualifies. The preview supplies simulated run metrics.

## Failure cost

- Death fails the contract. Any deposit is retained, carried consumables are lost, and trust takes a small hit.
  Successful runs spend only the consumable units used.
- Weapons and permanent gear are kept — the basic rifle stays with you.
- **Exception: limited-stock black market exotics are irreplaceable.** Bringing the experimental
  energy weapon on a risky job is genuinely tense. This is the one Tarkov-like element.
- Retry is free (no monetary cost to attempt again), but consumables must be re-bought.

The invoice lists the deposit and remaining balance separately. A failed
high-trust job retains its deposit. Payment-on-delivery failures pay zero.

## Current implementation

The v5 profile saves reputation, contract history with invoice summaries, an
archive of purchased intel, and a default kit alongside prior progression. Each
successful contract, including a replay, adds 3 points for a civilian-free ghost
clear, 2 for another civilian-free clear, or 1 for a clear with civilian casualties.
Failures earn 0. Civilians killed by guard fire (collateral) appear on the debrief but
count as neither casualties nor a lost clean clear. Reputation opens tiers 2 and 3 at 3 and 9 points. The contract
board also filters by faction trust. Existing saves seed reputation from past
clears and preserve earned tiers. The live debrief saves trust, inventory and
career changes alongside each settlement. Distinct clears still award gear and
perks through their configured milestones. The faction tradecraft catalog and
per-mission perk slots remain planned.

See [ProgressionState](../CONTRACTS.md#progressionstate-the-saved-profile),
[Contract](../CONTRACTS.md#contract),
[IntelPackage](../CONTRACTS.md#intelpackage), and
[the faction rules](setting-and-factions.md).
