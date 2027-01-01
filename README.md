# tac-fps

**One operator. One compound. Two hits to die.**

A single-player tactical FPS running straight in the browser — Ghost Recon-style planning leading into Ready or Not-style room clearing, built in stylized low-poly with [Three.js](https://threejs.org/), [TypeScript](https://www.typescriptlang.org/), and [Vite](https://vitejs.dev/). No downloads, no heavy engine, and no physics middleware — just custom raycasts, box/capsule collision, and a headless 60 Hz simulation.

> **Status:** Early playable alpha (pre-art/lighting pass). The core loop — contracts, briefings, stealth, room clearing, hostage extraction, and debrief invoices — is live and playable today.

---

## How a Contract Plays

1. **Take a job at the Operator's Desk** — Browse open contracts, study the compound floor plans, pick your insertion point, and set your loadout.
2. **Work the compound** — Slow-walk, crouch, lean around corners, and ease doors open quietly — or kick them in. Footsteps, door kicks, and gunshots travel across rooms and floors.
3. **Survive contact** — Mutual lethality means one or two hits drop either side. Manage discrete magazines (reloading early puts the partial mag back in your rig), keep civilians out of your line of fire, and drop guards before they can call a gunshot in.
4. **Extract & get paid** — Walk the hostage out before Alarm reinforcements close in, then return to the desk for your invoice, reputation, and faction trust.

---

## What's Playable Today

- **Two live missions**
  - **Nightingale** — A two-story mountain compound with a basement, multiple entry routes (front vs. service entrance), patrolling guards, civilians, and hostage extraction.
  - **Graybox Rescue** — A compact test compound for jumping straight into gunplay, doors, and stealth.
- **Deliberate gunplay & movement** — Carbine (semi/auto) and Sidearm with controllable climb recoil, discrete magazines, leaning, crouching, slow-walking, and vaulting.
- **Guards that see, hear, and coordinate** — Vision cones, reaction delays, patrols, investigation, searching, door handling, and multi-floor pursuit.
- **Escalating compound alert** — **Unaware → Suspicious → Alarm**. A guard who hears a shot tries to call it in unless you drop him first; hitting Alarm triggers reinforcements with a warning from your handler.
- **Civilians with stakes** — Civilians cower when startled. Harming one docks your payout and damages faction trust.
- **The Operator's Desk** — Contract board, SVG briefing floor plans, loadout selection, post-mission invoices, persistent save profiles, and a full in-game settings menu (sensitivity, FOV, audio, toggle/hold stances, rebindable controls).

---

## Play It Locally

Requires [Node.js](https://nodejs.org/) **22.18+** (used for native TypeScript execution in tests).

```bash
npm install
npm run dev
```

Open the local URL Vite prints (usually `http://localhost:5173`):

| Route | Where it takes you |
| --- | --- |
| `/src/ui/index.html` | **The Operator's Desk** — full loop: pick a contract, brief, load out, deploy, get paid |
| `/?mission=nightingale` | **Nightingale** — jump straight into the main compound (add `&insertion=service` for the side entrance) |
| `/` | **Graybox Rescue** — quick CQB sandbox |

Click the game window to lock the mouse. Press **Esc** anytime to pause, tweak settings, or rebind keys.

---

## Controls

All bindings can be customized in **Esc → Settings**.

| | Input | Action |
| --- | --- | --- |
| **Movement & Stealth** | **W A S D** / **Mouse** | Move and look |
| | **Shift** *(hold)* | Slow-walk (quietest) |
| | **C** | Crouch (quieter than walking) |
| | **Q / E** | Lean left / right |
| | **Space** | Vault |
| **Weapons** | **Left click** | Fire |
| | **R** | Reload (partial mags stay in your rig) |
| | **V** | Switch primary / secondary |
| | **B** | Cycle fire mode (semi / auto) |
| **Doors & Mission** | **F** | Open/close door quietly, free hostage |
| | **X** | Kick door open (loud) |

### Good to Know Before You Breach
- **Don't expect bullet sponges.** You go down in a couple of hits, and so do guards — check corners with **Q / E** before stepping into a doorway.
- **Track your mags.** Reloading with 12 rounds left doesn't merge ammo into a magic pool; you'll cycle back to that 12-round mag later.
- **Sound matters.** Running and kicking doors draws guards from nearby rooms and adjacent floors. Hold **Shift** or crouch when you don't know what's behind a door.
- **Watch the call-in.** If a loud shot goes off, you have a brief window to neutralize the guard who heard it before the whole compound goes to Alarm.

<details>
<summary><strong>Sandbox / Debug Hotkeys</strong> (dev sandbox mode only; disabled on live deployed contracts)</summary>

| Key | Action |
| --- | --- |
| **F2** / **F7** | Spawn a guard ahead (facing away / facing you) |
| **F3** | Toggle position & debug readout *(available in dev mode)* |
| **F4** | Toggle god mode |
| **F6** | Clear all guards |
| **F8** | Teleport between map anchors |
| **R** *(when dead)* | Quick restart |

</details>

---

## What's Coming Next

Active work is tracked in [docs/MILESTONES.md](docs/MILESTONES.md). Major upcoming milestones:

- **Night Mood & Art Pass** — Night lighting, room-driven materials, cover props, guard flashlights, and NVG polish.
- **Deeper Stealth (M5)** — Gradual awareness meter, HUD cues and barks, lethal/non-lethal takedowns, unconscious bodies, body discovery, and radio check-ins.
- **Live Drone Recon (M6)** — Fly over the compound before insertion to scout windows, track patrols, and tag targets.
- **Gunsmith & Gear Framework (M8)** — Attachments, suppressors, chest rigs controlling mag/gadget capacity, armor tradeoffs, and usable gadgets.
- **Factions & Contracts (M9–M10)** — Faction perks, intel purchases, and a full catalog of standalone contracts and compounds.

---

<details>
<summary><strong>Under the Hood & Developer Notes</strong></summary>

### Architecture Highlights
- **Headless simulation core:** Everything under `src/game/` (and pure AI, world, audio routing, and progression modules) has zero DOM or WebGL dependencies. The real game runs deterministically in Node under `node --test` — over 500 automated tests covering vision, hearing, alerts, multi-floor navigation, objectives, and progression.
- **No physics engine:** Custom AABB/capsule collision, fixed 60 Hz simulation step with frame interpolation, and per-frame mouse look for crisp responsiveness.
- **Single-source map graphs:** Compounds like Nightingale are authored as room-and-portal graphs (`MapGraph`) that derive both 3D world geometry and briefing SVG floor plans from the same data.
- **Centralized tuning:** Every gameplay number lives in `src/config/`.

### Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start Vite dev server with hot reload |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`) |
| `npm test` | Fast test tier (a few seconds) |
| `npm run test:full` | Fast tier + full-mission and multi-floor simulations |
| `npm run build` | Production bundle to `dist/` |
| `npm run preview` | Preview the production build locally |

### Repo Layout

| Path | Contents |
| --- | --- |
| `src/game/` | Game creation, fixed 60 Hz loop, event bus, and mission runner |
| `src/browser/` | Browser mission shell: Three.js scene runtime, HUD bridge, pause menu, and session loop |
| `src/types/` | Shared TypeScript data contracts and event map |
| `src/enemies/`, `src/stealth/` | Guards, civilians, compound director, locomotion, hostage escort, and alert state |
| `src/player/`, `src/weapons/` | Movement, health, footsteps, weapons, recoil, hitscan, and noise |
| `src/world/`, `src/mapgraph/` | Collision, navigation grid, hinged doors, and room-graph world derivation |
| `src/ui/`, `src/progression/` | HUD, Operator's Desk, briefing/debrief, economy, and versioned saves |
| `src/config/` | All gameplay tuning, weapons, enemies, missions, and maps |
| `tests/` | Fast unit/integration tests (`tests/slow/` holds full-mission simulations) |

### Docs
- [Design Overview](docs/DESIGN.md) — Pillars, game loop, stealth, gear, maps, progression, and hub design
- [Architecture](docs/ARCHITECTURE.md) — Module boundaries and simulation flow
- [Type Contracts](src/types/index.ts) — Shared TypeScript interfaces and event map
- [Milestones](docs/MILESTONES.md) — Roadmap and build order

</details>

---

## Credits

Third-party assets and licenses are tracked in [CREDITS.md](CREDITS.md). Low-poly weapon models by [notcplkerry](https://sketchfab.com/notcplkerry) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
