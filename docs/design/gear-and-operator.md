# Gear and operator

The operator's gear is paid for through contracts. Fit it to the job and its
intel, the faction consequences, and the room-clearing style you want to use.

## Gear and gunsmith

### Weapons
Real-world firearms. Base loadout is standard PMC gear: M4, SCAR, MP5, Glock, P226, Benelli
shotgun for breaching. Faction trust unlocks different catalogs.

### Gunsmith — five attachment slots per weapon
1. **Optic** — red dot, holographic, ACOG, thermal (corporate)
2. **Muzzle** — suppressor, compensator, flash hider, improvised suppressor (underworld, degrades)
3. **Underbarrel** — foregrip, laser, flashlight, electronic lockpick module (corporate)
4. **Magazine** — standard, extended, overpressure rounds (underworld), subsonic (quieter)
5. **Stock** — standard, folding, sawn-down (underworld, concealment), precision (less recoil)

Each attachment applies a flat modifier independently.
This keeps balance tractable (no testing 4,096 combinations per weapon).

### Faction gear identity
- **Government** — milspec. Proven, balanced, reliable. Military-grade suppressors, standard
  optics, body armor, flashbangs, breaching charges. You know what you're getting.
- **Corporate** — tech advantage. Thermal optics, electronic lockpicks, compact drone upgrades,
  EMP grenades (kill cameras/lights), prototype equipment. Rewards preparation and smart play.
- **Underworld** — nasty and unreliable. Cartel-modded AKs, overpressure rounds (punch cover),
  sawn-down barrels, jury-rigged suppressors that degrade, flechette rounds, direct energy
  weapons (silent, short range, charge-up), microchemical grenades (silent room clear),
  invisible shrapnel IEDs (planted during approach, triggered on demand). Powerful but morally
  uncomfortable — some gear has faction consequences if used on clean jobs (non-standard
  munitions in the after-action report costs government trust).

### Gadgets (carried separately from weapons)
- **Standard:** flashbang, breaching charge, smoke grenade
- **Corporate:** EMP grenade, electronic lockpick, drone battery extension
- **Underworld:** microchemical grenade, shrapnel IED, signal jammer

### Gear consequences
The after-action report shows non-standard munitions. Using underworld weapons on a
government contract can cost trust, so weigh the best tool against its political cost.

## Operator slots

A single operator equips physical gear through a paper doll. Each slot has a concrete tradeoff.

### Gear slots
- **Head — NVGs.** Start with nothing (squinting in the dark). Progression: gen-2 (green, grainy,
  limited FOV) → gen-3 (cleaner, wider) → digital with thermal overlay (corporate, high trust).
  Literally changes what the game looks like. Can be damaged (flashbang fries them for the
  rest of the mission).
- **Eyes — tactical optic.** HUD monocle or tactical glasses that display ammo, compass, objective
  markers. Without them, you check your magazine manually. A hardcore option for players who
  want less UI.
- **Torso — body armor.** Consumable Kevlar — stops 1-2 extra hits, then destroyed, rebuy each
  mission. The one exception to mutual lethality, and it's expensive and temporary. Heavier
  armor slows you slightly. Budget for the extra protection.
- **Rig — plate carrier / chest rig.** Determines magazine count and gadget slots. Light rig:
  2 mags, 1 gadget, full speed. Heavy rig: 4 mags, 3 gadgets, slightly louder footsteps.
  Carrying more equipment can make more noise.
- **Belt — sidearm + utility.** Pistol holster (always), plus flashlight, takedown knife, radio
  jammer, etc.
- **Feet — boots.** Standard, soft-sole (quieter on hard floors, stealth pick), heavy (louder but
  harder kicks, faster vault). Small but meaningful.
- **Backpack — optional.** Extra supplies, consumables, medical kit (survive one extra hit).
  But visible to enemies, bigger silhouette. Going without = the ghost's choice.

### Design principles
- Every slot trades one advantage for another.
- The stealth loadout: soft boots, light rig, NVGs, no backpack.
- The loud loadout: heavy armor, full rig, breaching charges stacked, doesn't care about noise.
- Same operator, different configurations, paid for by contracts.
- Consumables (Kevlar, medical kits, NVG repairs) are ongoing costs that keep the economy
  draining. The operator is free; his equipment is the expense.

## Magazines and quick use

Reload swaps discrete magazines and returns a partial magazine to the rig.
The rig determines carried capacity. The planned eyes-slot optic shows exact
round count. Without it, the operator checks the magazine manually. Add the
gadget quick-use action before enabling gadget effects. Number keys and a G-cycle
are approved candidates.

## Current implementation

The catalog uses the generic Carbine and Sidearm IDs. The game equips both
selected weapons and switches them with V by default. Switching cancels an
active reload. The loadout screen checks ownership, mission point
budget, difficulty-based gadget slot caps, and gear restrictions. Consumables
can stack up to available stock and each unit uses a slot. Permanent and exotic
gadgets are limited to one per item. Rig capacity, equipment slots, attachment
combinations, the real-world catalog, and gadget use are planned.
Reload already swaps in the fullest eligible spare and
retains a partial magazine. Spares come from weapon config today and the graybox
HUD always shows an exact ammo count. The rig and eyes-slot rules are planned.

See [Loadout and gunsmith types](../../src/types/progression.ts) and
[progression and economy](progression-and-economy.md).
