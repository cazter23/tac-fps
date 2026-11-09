# Brainstorm Session 1 — 2026-11-08

> Source record for the approved 8 November 2026 brainstorm. The current design lives in [docs/design/](../DESIGN.md#design-topics).
> Those topic docs supersede this record.

Decisions locked in this session. Spitballing stays in the chat; only approved ideas land here.

---

## Setting & identity

**You are a PMC — a private military contractor outfit that works outside the law.**

- Hired by anyone: governments, corporations, private clients. No allegiance.
- Morally ambiguous by design. Some ops you're clearly the good guys (hostage rescue for a
  government). Some are gray (corporate espionage extraction). Some are a bit reprehensible
  (the player knows they're on the wrong side and does the job anyway).
- The moral spectrum isn't a judgment system — no karma meter. The player sees what the job is
  in the briefing and decides to take it. The game doesn't punish or reward morality beyond the
  mission's own consequences.
- Civilians are a liability, not a moral lecture. Killing one is bad for business (score penalty,
  reputation hit), not a war crime screen. They're witnesses and complications.
- The hub is your outfit's operation: a contract board, an armory, a roster. Progression is
  building a business and a reputation, not earning medals.
- The tone is professional, not heroic. The debrief is an invoice, not a ceremony.

## Moral spectrum & consequences

- **Clean ops vs dirty ops — a real gameplay tradeoff, not a morality meter.**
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

**How trust works:**
- Completing a mission adjusts trust based on the client's faction and how clean the op was.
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
- Trust is a number per category. It's data, not narrative. Simple mechanically, rich in effect.

## Content tiers (build in order, stop when satisfied)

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

## Environments (map types)

Four core environments, in priority order. Each plays differently and leans toward different
factions.

1. **Compounds** — walled perimeter, a few buildings, exterior patrols. The Ghost Recon phase
   matters most here (approach choice, patrol timing). Bread-and-butter maps. Desert, jungle,
   mountain variants are art swaps on the same layout type. All factions use these.
2. **Research facilities** — tight, clean, indoor-heavy. Keycards or locked doors, fewer guards,
   potentially cameras later. Very Ready or Not. Corporate jobs primarily.
3. **Warehouses / industrial** — docks, factories, storage yards. Dark, cluttered, lots of cover.
   Bad drone visibility (roofing). Unreliable intel fits naturally. Underworld territory.
4. **Residential** — estates, villas, apartment buildings. Civilians *live here*, which changes
   everything. The target's family is upstairs. Neighbors are behind thin walls. This is where
   the moral ambiguity gets dark and the civilian system becomes the main challenge. Needs
   verticality (real floors, stairs as a gameplay space, sound between floors). All factions.

Later expansion candidates (not in v1): military bases, embassies/offices.

## Gear & gunsmith

### Weapons
Real-world firearms. Base loadout is standard PMC gear: M4, SCAR, MP5, Glock, P226, Benelli
shotgun for breaching. Faction trust unlocks different catalogs.

### Gunsmith — five attachment slots per weapon
1. **Optic** — red dot, holographic, ACOG, thermal (corporate)
2. **Muzzle** — suppressor, compensator, flash hider, improvised suppressor (underworld, degrades)
3. **Underbarrel** — foregrip, laser, flashlight, electronic lockpick module (corporate)
4. **Magazine** — standard, extended, overpressure rounds (underworld), subsonic (quieter)
5. **Stock** — standard, folding, sawn-down (underworld, concealment), precision (less recoil)

Stats are composable: each attachment is a flat modifier, no interactions between attachments.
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
Using underworld weapons on a government contract can cost trust — the after-action report
shows non-standard munitions. Creates a real loadout decision: the best tool for the job might
not be worth the political cost.

## Narrative delivery (no dialogue)

No real-time dialogue, no conversation trees, no response options. The player's language is
their actions. Narrative is delivered through framing, not conversation.

- **Briefing text** — the client describes the job. Their framing reveals their angle and moral
  position. This is where the player decides whether to take the contract. Written as mission
  data (a string), not a cutscene.
- **Environmental storytelling** — placed objects, animation states, and scene details tell the
  real story during the mission. The researcher's desk has family photos. The hostage backs away
  from you. The "prison" doesn't look like one. No words needed.
- **Intel pickups** — documents, laptops, phones the player can interact with. Short text overlay
  (like reading a note in a horror game). An email, a ledger, a photo. Gives the player
  information the briefing didn't, and lets them piece together what's really going on.
- **Handler radio chatter** — short, one-way text lines at the top of the screen during missions.
  Operational callouts ("movement near east gate, stay low") plus occasional lines that carry
  moral weight ("client confirms target is hostile... take that how you will"). No response
  needed. Makes you feel part of an operation.
- **Debrief** — cold, professional summary. "Researcher delivered to client. Contract fulfilled."
  Occasionally followed by consequences visible in the hub: a news ticker, a new contract that
  references the outcome, a faction trust shift. The game shows, never judges.

All of this is cheap to build: strings in mission data, interaction points that show text, placed
props, and UI that already exists. No voice acting, no dialogue system, no branching conversation
logic.

## Sample missions

**"Nightingale" — Government, Compound, Hostage Rescue.**
Aid worker grabbed by militia in a mountain compound. Clean job, good intel, floor plans provided.
Three buildings, 8-10 guards, hostage in the main building's basement. Tutorial-tier mission.
Almost too easy — sets up later missions where nothing goes as planned.

**"Proxy" — Corporate, Research Facility, Extraction.**
Biotech firm wants their researcher pulled from a competitor's lab. Briefing says "she wants to
leave." She doesn't. Lab techs everywhere (civilians who panic and run for alarms). Environmental
storytelling (her desk, her demeanor) tells the real story. The game never confirms whether this
is a rescue or a kidnapping.

**"Ledger" — Underworld, Warehouse, Intel Recovery.**
A fixer wants a laptop from a dockside warehouse before a police raid at dawn. Timer mission.
Intel says four guards; there are nine (client lied). Layout doesn't match the briefing. You're
helping a criminal destroy evidence, and the pay is excellent. Potential tier-3 arc hook: what's
on the laptop.

**"Lullaby" — Government, Residential, HVT Capture.**
Crime boss in a suburban villa. His family is home, kids sleeping upstairs. Government wants him
alive (non-lethal requirement on target). Guards are private security, professional but not
military. The difficulty is navigating a house full of sleeping civilians and subduing a target
in bed next to his wife. The mission that makes the player feel the weight of the PMC life.

## Progression

### Core principle
**Mutual lethality means no power curve.** One bullet kills everyone, forever. Progression
cannot make you stronger. It gives you options, information, and access. The actual power curve
is the player getting better. Hour-forty you clears a compound that hour-one you couldn't, with
the same rifle.

### Four axes of progression

**1. Money (the spine)**
Contracts pay out — the debrief is an invoice. Money drains through:
- **Weapons & attachments** — permanent unlocks once bought.
- **Consumable gadgets** — flashbangs, breaching charges, IEDs bought in stock, spent per mission.
  The loadout screen becomes an economic decision: three breaching charges on an 8k job is a real
  choice.
- **Purchasable intel** — before a mission, spend money on intel packages (guard count, patrol
  schedules, floor plans). Government jobs with high trust give this free. Dirty jobs with bad
  clients? Pay a fixer out of pocket to find out what you're actually walking into, or go in
  blind and keep the margin. Turns "unreliable intel" from a punishment into a priced gamble.

**2. Faction trust (gates + contract quality)**
Already designed above. Gates the contract board and gear catalogs. But trust also affects
*how contracts work*, not just which ones appear:
- **High trust:** better upfront payment (or deposit — failure still nets you something), more
  accurate intel included free, and faction support options on missions.
- **Low trust:** payment on delivery only, worse intel, no support. Underworld specifically:
  low-trust clients may short you on payout or withhold the "clean work bonus." Building
  underworld trust means building a reliable criminal partnership; without it, they lie about
  the intel *and* the money.
- **Faction support** (high trust, per faction):
  - Government: sniper covering extraction, QRF on standby (faster reinforcement timer for you)
  - Corporate: cameras disabled for X seconds, electronic locks pre-bypassed, target location
    confirmed
  - Underworld: inside man leaves a door unlocked, guard schedule leaked, escape vehicle staged
  - Mechanically these are modifiers on mission data, not new systems: a timer, a removed lock,
    a damage zone during extraction.

**3. Perks (from factions, not a skill tree)**
Each faction teaches you tradecraft as trust grows. Equip 2-3 perk slots per mission (part of
loadout, not a stacking pile).
- **Government:** breath control (steadier aim), breaching discipline (kicks stun longer),
  tactical awareness (longer tag duration from drone)
- **Corporate:** faster electronic lockpick, drone battery efficiency, enhanced thermal optic
  range
- **Underworld:** faster takedowns, quieter movement on hard floors, improvised suppressors
  last longer
All options, never stat boosts. The perk list is another expression of "what kind of operator
did you become."

**4. Reputation (the wrapper)**
One outfit-level number: total contracts weighted by how clean they ran. Unlocks contract tiers
(difficulty levels). Basically your "level," but it's a business metric, not an XP bar.

**Codename system (from MGS).** The debrief already computes your style — ghost, clean, loud,
messy, lethal, non-lethal. Aggregate across your career and the world names you. Three ghost
clears and you're "the Phantom." All-loud and you're "the Hurricane." Pure flavor computed from
stats already tracked — zero new systems. The game holding up a mirror: this is who you've become.

### Failure cost
- Death fails the contract. No pay. Consumable gadgets spent are lost. Small faction trust hit.
- Weapons and permanent gear are kept — you don't lose your rifle.
- **Exception: limited-stock black market exotics are irreplaceable.** Bringing the experimental
  energy weapon on a risky job is genuinely tense. This is the one Tarkov-like element.
- Retry is free (no monetary cost to attempt again), but consumables must be re-bought.

## Overarching world & narrative

No main quest, no story missions, no narrator. The world reveals itself through the work.

**How it's told:**
- Briefing text, intel pickups, handler lines, and the hub news ticker. All things already in the
  mission data — the "story" is a spreadsheet of recurring names and references planted across
  missions, not code or cinematics.
- Early game, contracts seem unrelated. But intel pickups start rhyming — a name from one mission
  appears in a document three missions later. The aid worker you rescued works for a company that
  later hires you. The laptop from one job is referenced in a completely different facility.

**What it reveals (three depth levels):**
- **Surface:** contracts, factions, gear. The game is fun without looking deeper.
- **Mid:** recurring names, companies, events across missions. The news ticker shows consequences
  of your work. A picture of specific power players in the world emerges.
- **Deep:** the three factions are one system. Government contracts corporations to run black
  sites. Corporations hire underworld fixers for deniable problems. Underworld launders through
  corporate shells that lobby the government. A closed loop, and you're the tool every part uses.
  The clean jobs and the dirty jobs serve the same machine.

**The intel archive:** a hub screen where every intel pickup collected across all missions is
stored and readable. Without it, the player can't connect dots. With it, the hub becomes a
conspiracy board — pinned documents with string between them. Fits the operations room fantasy.
Zero new systems (it's a list UI over collected data).

**The handler** knows more than they say. Late-game handler lines hint at this. Tier-3 faction
arcs, when built, are where the convergence pays off — different arcs approach the same web from
different angles.

**Specifics (power players, the conspiracy, recurring names) to be designed later.** The
structure is locked; the content is authored as data when missions are written.

## The hub (operations room)

Flat screens that feel like a place. The player sits at a PMC operator's desk. Everything
between missions is accessed from this one scene. Six clickable elements:

1. **Laptop — contract board.** Available jobs filtered by rep tier and trust. Shows client,
   faction, mission type, environment, difficulty, base pay, intel quality. Contracts rotate;
   declining one doesn't guarantee it returns. Dirty jobs sit next to clean ones.
2. **Locker — loadout & armory.** Weapons mounted, attachments in drawers, consumable gadgets
   on a shelf. The gunsmith lives here. Locked items visible but greyed with requirements.
   Gets fuller as you progress.
3. **Wall map — faction standings & world state.** Pins and string. Trust shown visually, not
   numerically. News ticker along the bottom (consequences of past missions as headlines).
   Intel archive lives here too.
4. **Phone — handler notes.** One or two lines between missions. "The Meridian people are
   asking about you again." Flavor text driven by faction state. Practically free to build.
5. **Board — career.** Codename, reputation tier, mission history, career stats. The pattern
   of who you've become.
6. **Safe — finances.** Balance, recent payouts, expenses. Reinforces the PMC-as-business
   fantasy.

**Room evolves with progression:** bare early game → photos and gear mid game → fully kitted
late game. Conditional art swaps based on rep thresholds, not new systems.

**Ambient mood:** quiet. No music or very low. Fan hum, distant traffic, rain. Contrast with
tense missions makes the hub feel like decompression.

## Art & asset approach

- **3D gameplay: all code geometry.** Walls, floors, doors = boxes. Cover = composed primitives.
  Enemies/civilians = capsule-and-box figures. Weapons = assembled geometric shapes. Night ops
  + good lighting + post-processing makes this look intentional, not cheap.
- **Hub: AI-generated background images.** A dark PMC office scene, with HTML/CSS UI layered on
  clickable hotspots. 3-4 image variants for progression stages.
- **Audio: synthesized (Web Audio API).** Gunshots, footsteps, doors, ambient. Clean and readable
  over realistic. Mall-zombies already proved this works.
- **Briefing top-down: a camera pointed down at the 3D map** with a satellite-image post-process.
  Free from existing geometry.
- **Narrative text: AI-drafted, human-curated.** Briefings, intel pickups, handler lines, news
  ticker. The content AI is best at.
- **Optional later: free CC0 low-poly weapon models** (Kenney.nl, Poly Pizza) to replace code
  geometry guns. The asset pipeline already supports this. Polish, not required.

## Operator (one character, gear slots — not stats)

One operator, not a roster. Upgrades are equipment on his body, not abstract numbers. A paper
doll system where every slot is a physical piece of gear with a concrete tradeoff.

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
  armor slows you slightly. An economic decision, not a free upgrade.
- **Rig — plate carrier / chest rig.** Determines magazine count and gadget slots. Light rig:
  2 mags, 1 gadget, full speed. Heavy rig: 4 mags, 3 gadgets, slightly louder footsteps.
  How much stuff you strap on = how much noise you make.
- **Belt — sidearm + utility.** Pistol holster (always), plus flashlight, takedown knife, radio
  jammer, etc.
- **Feet — boots.** Standard, soft-sole (quieter on hard floors, stealth pick), heavy (louder but
  harder kicks, faster vault). Small but meaningful.
- **Backpack — optional.** Extra supplies, consumables, medical kit (survive one extra hit).
  But visible to enemies, bigger silhouette. Going without = the ghost's choice.

### Design principles
- Every slot is a tradeoff, never a straight upgrade. Consistent with no-power-curve.
- The stealth loadout: soft boots, light rig, NVGs, no backpack.
- The loud loadout: heavy armor, full rig, breaching charges stacked, doesn't care about noise.
- Same operator, different configurations, paid for by contracts.
- Consumables (Kevlar, medical kits, NVG repairs) are ongoing costs that keep the economy
  draining. The operator is free; his equipment is the expense.

## Map design principles

### Core rules (every map follows these)
- **No long straight corridors.** Every path turns, branches, or opens into a room within ~10m.
  Keeps vision limited, makes the drone phase valuable.
- **Every room has two ways in.** The most important rule. One door = trivial breach. Two doors =
  which do I enter, and what if someone comes through the other? Back doors, windows, vents all
  count. Dead ends are wasted space.
- **Sight lines are currency.** Long sight lines (windows, courtyards) trade information for
  exposure. Short sight lines (doorways) are safe but blind. The player constantly trades
  between these.
- **Verticality creates asymmetry.** Stairs, raised platforms, watchtowers, sunken rooms. Going
  up a staircase into the unknown is peak tension. Even compounds should have some elevation.
- **Sound propagation shapes the map.** Closed doors muffle. Open courtyards carry. Concrete
  echoes. The player should intuit "if I shoot here, who hears it?" from the space. Thick walls
  contain suppressed shots. Thin residential walls don't.
- **Civilian placement is the moral architecture.** A guard near a civilian is a harder problem
  than a guard alone. Civilians at chokepoints, near objectives, and in mandatory rooms create
  hesitation moments. Map design = designing moments of hesitation.

### Per-environment character
- **Compounds:** perimeter wall, 1-2 buildings, exterior cover (vehicles, crates), a yard. Drone
  scans exterior + windows. 3-5 rooms per building, central hallway or open plan. Should feel
  plannable from drone footage.
- **Research facilities:** claustrophobic. Long hallways, lab rooms, offices. Locked doors
  needing tools/keycards. Drone almost useless (all interior). Intel packages matter most.
  Institutional feel — repeating shapes, numbered doors, grid logic.
- **Warehouses:** open chaos. One big space broken by crates, shelving, vehicles. Office rooms
  at edges. Catwalks above for elevation. Drone sees through skylights but interior is dark.
  Flashlight essential, NVGs earn their cost.
- **Residential:** intimate. Small personal rooms, furniture as cover with human context. Narrow
  hallways. Stairs unavoidable. Doors everywhere. Sound between floors. Every room might hold
  a sleeping civilian. The player feels like an intruder, not a soldier.

### Map pipeline (technical)
Maps are authored as **room graphs** (data), not free-form geometry. A map = a list of rooms
with shape, size, door connections, and properties (windows, elevation, civilian spawns, cover).
A builder generates the 3D geometry from the graph. Benefits:
- AI agents create/iterate maps by editing data
- Gameplay validation before rendering (two-exit rule, sight line ranges, sound propagation)
- Map variants (same graph, different furniture) are trivial

## Target experience (the thirty seconds the game is built to produce)

Night compound. Drone tags glow through walls — but one went stale and the briefing undercounted.
Player crosses gravel slow because the noise meter says so, hugs a humming generator because it
masks footsteps, times a patroller's turn they memorized from drone footage. Cracks a door a few
degrees — unbriefed civilian in the kitchen — eases it shut, takes the pantry window instead
(two-entries rule). Closes on the fifth guard from behind; a floorboard creak makes his awareness
sliver flicker and he mutters. Takedown prompt: tap = blade, hold = choke. Player chooses choke
(government reads after-action reports), having steered him down behind the couch out of the
doorway's sightline, because bodies can't be dragged. Wake timer starts silently. Handler: "Radio
check-in cycle in ninety. If he's on the roster, that's your window." The objective is upstairs.
The stairs are open to the landing above.

Every beat above maps to a locked system. This scene is the acceptance test for the whole design:
when the game can produce it, the core is done.

## Gaps revealed by the target scene (all approved)

1. **Partial door opening.** Hold-F is an *analog* open — the door follows while held, stops on
   release. Crack it, peek through the gap, close it again. Half of Ready or Not's tension is
   this one verb. (Slow-open and kick already exist; this replaces/extends slow-open.)
2. **Ambient sound masking.** Loud ambient sources (generators, rain, a TV) locally raise the
   hearing threshold — one subtraction in soundModel. Gives maps an acoustic design layer and a
   free mission modifier: weather. "Storm tonight — their ears are half gone" is an intel line,
   a mood, and a difficulty knob in one.
3. **Guard vocal barks.** The awareness meter needs a voice: a mutter when it flickers, "who's
   there?" while filling, a shout on commit. Short text barks + synthesized grunts. Moves stealth
   feedback off the HUD into the world (matters for no-HUD hardcore players).
4. **Gadget quick-use controls.** Number keys or a G-cycle for flashbangs/charges/etc. Must exist
   before gadgets do.
5. **No prone in v1.** Crouch is the lowest stance. Prone buys little indoors, costs a lot of
   animation and collision work.
6. **Ammo model: discrete magazines.** Reload swaps the mag; partial mags go back in the rig; no
   magic pooling. Exact round count visible only with the tactical glasses (eyes gear slot).

## Stealth & the alert system (reconstructed — was lost from DESIGN.md, re-apply this)

Stealth is a **layer on top of the tactical core, not a second game**. Two playstyles must both
work: ghosting a compound without raising an alarm, and opening quiet then going loud when it
falls apart. One system serves both: a compound-wide alert level that every stealth event pushes
up and every consequence reads from. Mutual lethality gives stealth teeth — being seen gets you
killed fast. The per-guard awareness meter must come first; without a readable warning, a guard
who kills you instantly is unfair, not tense.

### The alert dial (compound-wide, three tiers)
- **Unaware.** Guards follow routines. Baseline.
- **Suspicious.** Triggered by a found body/unconscious guard, a missed radio check-in, a noise
  investigated without finding the cause, or a guard who glimpsed you and lost you. Guards search,
  patrols tighten. **Decays back to Unaware** after a quiet cooldown.
- **Alarm.** Triggered by a guard who sees you and **calls it in** (a 1-2s radio action —
  killing/stopping him first prevents it), or an unsuppressed gunshot a guard reacts to. Guards
  converge, reinforcements arrive on a timer, mission consequences fire. Does not decay.

**Consequences are mission data (`alertRules`), not code.** Hostage executed on a timer after
Alarm; intel wiped; extraction goes hot. The objective system reacts to an `alert-changed` event.

**Ghost bonus:** finishing without ever reaching Alarm (stricter: never Suspicious) pays extra.

### Takedowns: lethal or non-lethal (player's choice)
A silent close-range attack on an **unaware** guard (from behind / outside his cone, meter empty).
- **Lethal:** final. Body can still be found.
- **Non-lethal:** unconscious for a wake timer, then wakes groggy → Suspicious. Can be found while
  down. Riskier, but pays a debrief bonus (clean non-lethal run).
- Both take ~1s (player committed/vulnerable) and make a small quiet `takedown` noise.
- **Civilians are never takedown targets.** Hurting one still fails/tanks the op.
- **Not in v1:** tying up guards, dragging bodies. Bodies lie where they fall, so *where* you take
  a guard down is the skill (dark corners, rooms with the door shut).

### Bodies & check-ins
- A guard who sees a dead/unconscious guard → Suspicious, searches from that spot.
- Guards check in on an interval (config, per guard; some have none). A down/dead guard who misses
  a check-in → Suspicious around his post. Gives the drone phase a job: learn who checks in, when.

### Per-guard awareness meter (shape agreed; numbers TBD)
Replaces today's fixed `reactionSeconds`. Fills while the player is seen; its rate and the guard's
reaction depend on:
- **Readiness changes the fuse.** Unaware guards commit slowly (1-2s), alerted guards fast,
  engaged guards instantly. An alert guard is still fast (corners stay scary); an unaware one can
  be caught.
- **Fill rate depends on exposure.** Slower at range, crouched/slow-walking, at the cone edge, or
  head-only (a lean peek); faster close, upright, in the open. Light level fits here (night ops).
- **Surprise.** Killing an unaware guard inside his fuse = he never reacts. Noise pushes guards in
  range to the short fuse; `suppressed-shot` (~5m) is the quiet option.
- **First-shot warm-up.** The first shot after committing is less accurate than the rest.
- **Feedback.** The player must learn they're being noticed — HUD cue + guard vocal barks (mutter
  on flicker, "who's there?" filling, shout on commit).

### Contracts/scoring this touches (deliberate, shared-file changes — flag in DEVLOG)
- `DebriefResult` gains `kills`, `nonLethalTakedowns`, `peakAlert` (`unaware|suspicious|alarm`),
  `ghost` (bool). Weights in config. Changes the scoring Codex built.
- `Mission` gains `alertRules`; the guard spawn gains an optional `checkIn` interval.
- New events: `alert-changed` ({level, cause}), `takedown`, `body-found`, `checkin-missed`,
  `callin-started` / `callin-interrupted`. New SoundEvent type: `takedown`.

### Stealth build order (each step playable before the next)
1. **Awareness meter** — replace fixed `reactionSeconds`; HUD cue + barks. Nothing else is fair
   without it.
2. **Alert dial** — three tiers, call-in action, `alertRules`, `alert-changed`, HUD indicator;
   wire to hostage + reinforcement consequences.
3. **Takedowns & bodies** — the lethal/non-lethal choice, wake timer, body discovery.
4. **Check-ins & ghost scoring** — radio check-ins, new debrief fields and bonus.

**Later, not v1:** light/shadow visibility, body dragging, tying up guards, thrown distractions.

**Who builds what:** awareness meter, guard reactions, takedowns, bodies = 3D core (Claude). The
alert state machine, `alertRules` handling, scoring/contract changes, HUD indicator = pure
logic + UI (Codex).

Each tier is a complete, playable game. Tier 3 is what makes it great, but tiers 1+2 are already
good. Don't build tier 3 before tier 2 has enough standalone missions to feel like a full game.
