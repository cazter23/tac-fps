# Narrative

## Delivery

Briefings, discoveries, and one-way handler text frame the work. The player responds through
mission choices and actions. Conversation trees, response prompts, and voice acting are out of scope.

- **Briefing text** — the client describes the job. Their framing reveals their angle and moral
  position. This is where the player decides whether to take the contract. Store it as a string in the mission data.
- **Environmental storytelling** — placed objects, animation states, and scene details tell the
  real story during the mission. The researcher's desk has family photos. The hostage backs away
  from you. The "prison" doesn't look like one.
- **Intel pickups** — documents, laptops, phones the player can interact with. Short text overlay
  (like reading a note in a horror game). An email, a ledger, a photo. Gives the player
  information beyond the briefing and helps them piece together what happened.
- **Handler radio chatter** — short, one-way text lines at the top of the screen during missions.
  Operational callouts ("movement near east gate, stay low") plus occasional lines that carry
  moral weight ("client confirms target is hostile... take that how you will").
- **Debrief** — cold, professional summary. "Researcher delivered to client. Contract fulfilled."
  Occasionally followed by consequences visible in the hub: a news ticker, a new contract that
  references the outcome, a faction trust shift.

Use mission strings, interaction points that show text, placed props, and the existing UI.

## The wider world

The world reveals itself through contracts. The structure excludes a main quest, dedicated
story missions, and a narrator.

### Recurring details

- Author recurring names and cross-mission references in briefing text, intel pickups,
  handler lines, and the hub news ticker.
- Early game, contracts seem unrelated. But intel pickups start rhyming — a name from one mission
  appears in a document three missions later. The aid worker you rescued works for a company that
  later hires you. The laptop from one job is referenced in a completely different facility.

### Three depths

- **Surface:** contracts, factions, gear. The game is fun without looking deeper.
- **Mid:** recurring names, companies, events across missions. The news ticker shows consequences
  of your work. A picture of specific power players in the world emerges.
- **Deep:** the three factions are one system. Government contracts corporations to run black
  sites. Corporations hire underworld fixers for deniable problems. Underworld launders through
  corporate shells that lobby the government. A closed loop, and you're the tool every part uses.
  The clean jobs and the dirty jobs serve the same machine.

**The intel archive:** a hub screen where every intel pickup collected across all missions is
stored and readable. The archive gives the player a way to connect dots across jobs. Present the list of collected
documents as a board with pins and string.

**The handler** knows more than they say. Late-game handler lines hint at this. Tier-3 faction
arcs, when built, are where the convergence pays off — different arcs approach the same web from
different angles.

Author the specific power players, conspiracy details, and recurring names as mission data
when writing the contracts.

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
Intel says four guards. There are nine, and the layout differs from the briefing. You're
helping a criminal destroy evidence, and the pay is excellent. Potential tier-3 arc hook: what's
on the laptop.

**"Lullaby" — Government, Residential, HVT Capture.**
Crime boss in a suburban villa. His family is home, kids sleeping upstairs. Government wants him
alive (non-lethal requirement on target). Guards are private security, professional but not
military. The difficulty is navigating a house full of sleeping civilians and subduing a target
in bed next to his wife. The mission that makes the player feel the weight of the PMC life.

The operations preview currently lists Nightfall, Cold Signal, and Black Current.
Those are placeholder Mission records. The four missions above are the approved
content examples. The current civilian system cowers even for `behavior: 'flee'`.
Proxy's lab techs running for alarms are planned. Names of recurring power
players, specific connections, and tier-three branches are open for authoring.
Lullaby requires a live capture. Its completion condition is open alongside the
v1 limit on restraining guards.

See [Mission narrative fields](../CONTRACTS.md#planned-mission-fields),
[the operator's desk](hub.md), and [faction content tiers](setting-and-factions.md#content-tiers).
