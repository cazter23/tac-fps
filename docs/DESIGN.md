# Tactical FPS design

A single-player browser FPS. Ghost Recon-style reconnaissance leads into Ready or Not-style
room clearing. You run one operator for a private military contractor outfit, taking work from
governments, corporations, and the underworld. The game uses stylized low-poly geometry and
favors night operations.

## Pillars

1. **Mutual lethality.** One or two hits can kill either side. Gear opens up approaches.
   Survival depends on judgment and execution, with limited protection from consumables.
2. **Sound drives decisions.** Footsteps, shots, and door kicks give away position. Suppression,
   slower movement, and quiet entry let you choose who hears you.
3. **Deliberate CQB.** Lean around corners, slice the pie, and check doorways at a controlled
   pace. The movement verbs are walking, slow-walking, crouching, and vaulting.
4. **Incomplete information.** Briefings vary in reliability. Recon reveals patrols and windows,
   but entering an unseen room still carries risk.

## The game loop

1. **Contract and briefing.** Pick a job at the operator's desk. Read the client terms, objective,
   satellite-style map, and estimated threats. Buy intel or prepare a loadout as the job warrants.
2. **Drone recon.** Fly above the site, look through windows, and tag exposed targets. Acquisition
   distinguishes spotted and identified contacts. Markers can appear through walls. Interiors
   remain largely hidden.
3. **Insertion.** Choose an approach, such as the exposed main gate, a side breach, or roof access.
4. **Operation.** Clear rooms, avoid harming civilians, and complete the objective. A quiet start
   can turn into a fight. The same mission systems support either approach.
5. **Extraction.** Get the objective and operator out. Reinforcements on harder jobs can threaten
   ground you already cleared and force a faster tempo.
6. **Debrief.** Return to the desk with an invoice and after-action report. Progression buys
   options, information, and access. Performance builds reputation and changes faction trust.

Missions reuse the same systems and maps. Objectives include hostage rescue, HVT capture or
kill, intel recovery, and sabotage. Hostage rescue is the first live mission. Harder jobs can
add space, guards, civilians, and time pressure. Daytime is an option for early jobs, with
night favored for later operations.

## Controls

Current defaults from [config/controls.ts](../src/config/controls.ts).

| Input | Action |
| --- | --- |
| **WASD**, **mouse** | Move and look |
| **Left click**, **R** | Fire and reload. Partial magazines stay in the rig. |
| **V** | Switch primary and secondary. Cancels an active reload. |
| **B** | Cycle available fire modes. The rifle starts on semi. |
| **Shift** (hold) | Slow-walk quietly |
| **Q / E**, **C**, **Space** | Lean left/right, crouch, vault |
| **F**, **X** | Interact or swing the door quietly with F. Kick a closed door with X. |

Planned controls. Tap for a lethal takedown and hold for a non-lethal choke. Hold **F** for
analog door movement that stops on release. Gadget quick-use will use number keys or a
**G** cycle. The takedown binding and gadget scheme are open.

## Scope discipline

- **Solo first.** Prove the loop with one operator. A later squadmate prototype starts with
  one teammate and three commands (follow, hold, stack up).
- **Stealth is a layer.** Support both ghosting and a quiet approach that becomes a fight.
  Use the same tactical simulation and compound alert dial for both.
- **Civilians create hesitation.** Build the cower and panic behaviors needed by missions.
  Defer commands, surrender, compliance, and arrests. Crouch is the lowest stance in v1.
- **Keep the meta layer at the desk.** Faction trust and consequences carry between jobs.
  Defer a strategic world simulation and persistent squad.
- **Build faction content in tiers.** Start with trust and gates, then author standalone
  contracts. Add branching faction arcs only after the standalone catalog feels complete.

## Design topics

| Topic | Decisions |
| --- | --- |
| [Setting and factions](design/setting-and-factions.md) | PMC identity, client tradeoffs, trust, and content tiers |
| [Detection and stealth](design/stealth.md) | Awareness, alert, takedowns, bodies, and radio check-ins |
| [Progression and economy](design/progression-and-economy.md) | Pay, intel, support, failure cost, perks, reputation, and codenames |
| [Gear and operator](design/gear-and-operator.md) | Weapons, gunsmith, equipment slots, magazines, and gadgets |
| [Maps](design/maps.md) | Layout, environments, sound propagation, and room graphs |
| [Narrative](design/narrative.md) | One-way delivery, recurring world, and sample missions |
| [The operator's desk](design/hub.md) | Six hub hotspots and what each screen does |
| [Art and audio](design/art-and-audio.md) | Geometry, lighting, briefing imagery, hub art, and synthesized sound |
| [Target experience](design/target-experience.md) | The thirty-second scene and its six acceptance gaps |

See [Architecture](ARCHITECTURE.md), [Type contracts](../src/types/index.ts), and [Milestones](MILESTONES.md)
for implementation, data, and build order.
