# Progression and economy

## Core principle

**Mutual lethality means no power curve.** Progression gives you options, information, and
access. The actual power curve is the player getting better. Hour-forty you clears a compound
that hour-one you couldn't, with the same rifle. The current rifle kills a guard in one hit.
The basic pistol takes two, and a guard takes two hits to kill the player. Preserve that live
baseline. The approved gear design adds limited, paid hit protection through armor and medical kits.

## Four axes of progression

### Money

Contracts pay out through the debrief invoice. Money drains through the following purchases.

- **Weapons & attachments** — permanent unlocks once bought.
- **Consumable gadgets** — flashbangs, breaching charges, IEDs bought in stock, spent per mission.
  The loadout screen becomes an economic decision: three breaching charges on an 8k job is a real
  choice.
- **Purchasable intel** — before a mission, spend money on intel packages (guard count, patrol
  schedules, floor plans). Government jobs with high trust give this free. Dirty jobs with bad
  clients? Pay a fixer out of pocket to find out what you're actually walking into, or go in
  blind and keep the margin. Turns "unreliable intel" from a punishment into a priced gamble.

### Faction trust

Government, Corporate, and Underworld trust gate the contract board and gear catalogs.
Trust also changes the terms and quality of an offer.

- **High trust:** better upfront payment (or deposit — failure still nets you something), more
  accurate intel included free, and faction support options on missions.
- **Low trust:** payment on delivery only, worse intel, no support. Underworld specifically:
  low-trust clients may short you on payout or withhold the "clean work bonus."
  Higher Underworld trust makes both the intel and the payout more reliable.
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

**Codename system (from MGS).** The planned debrief classifies runs as ghost, clean,
loud, messy, lethal, or non-lethal.
Aggregate those results across the career. Three ghost clears earn “the Phantom.” All-loud
earns “the Hurricane.” Codenames are flavor computed from the run record.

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

The v2 profile saves balance, unlocked items, and distinct completed missions.
The existing tier gate counts distinct clean clears. Awards use the best
successful payout and retain clean-clear status. Scoring uses success, civilian
deaths, accuracy, and time. Failure currently pays zero. The preview can grant
gadgets and perks as milestone awards, and purchase logic uses tier and currency.
Gadget ownership persists, without per-unit stock or consumption. The perk helper
already supports ordered, stackable stat multipliers and flags. The faction
tradecraft catalog and per-mission perk slots are planned. Trust, reputation
weighting, contract terms, spendable intel, failure inventory loss, and career
style classification are planned as well.

See [ProgressionState](../CONTRACTS.md#progressionstate-the-saved-profile),
[Contract](../CONTRACTS.md#contract),
[IntelPackage](../CONTRACTS.md#intelpackage), and
[the faction rules](setting-and-factions.md).
