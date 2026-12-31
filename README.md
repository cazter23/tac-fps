# tac-fps

A single-player tactical FPS that runs in the browser. You play one operator for a private
military contractor: take a contract at the operator's desk, scout the compound, choose your
way in, and clear it under mutual lethality, where one or two hits kill either side.
Ghost Recon-style recon leads into Ready or Not-style room clearing, in stylized low-poly at night.

Built with [Three.js](https://threejs.org/) and [Vite](https://vitejs.dev/) in TypeScript,
with no physics engine (raycasts and simple box and capsule collision). Vibe-coded with
Claude Code (and Codex earlier on).

## What you can play today

- **Two live missions.** *Graybox Rescue* (the test compound) and *Nightingale*, a two-floor
  mountain compound with a basement. Free the hostage and walk them out to extraction.
- **Gunplay.** Rifle and pistol with recoil, fire modes and discrete magazines (a partial
  magazine stays in the rig). Lean, crouch, slow-walk and vault.
- **Guards that see and hear.** Vision cones, a reaction delay and lethal fire. Hearing is by
  distance, so footsteps, gunshots and door kicks give you away. Guards patrol, investigate,
  search, open doors, and follow you between floors.
- **A compound alert.** Unaware, Suspicious and Alarm. A guard who hears a shot calls it in
  unless you drop him first. Alarm brings reinforcements, and your handler warns you before
  they arrive.
- **Civilians.** They cower with their hands up. Killing one costs you pay and trust.
- **The operator's desk.** Contract board, briefing with floor plans, loadout, an invoice
  after each job, reputation and faction trust, and a saved profile.

On the way: an awareness meter, takedowns and bodies, drone recon before insertion, the gear
framework and more contracts. See [docs/MILESTONES.md](docs/MILESTONES.md).

## Getting started

You need [Node.js](https://nodejs.org/) 22.18 or newer (for native TypeScript execution in `npm test`).

```
npm install
npm run dev
```

Then open the URL Vite prints (normally http://localhost:5173):

| Page | What it is |
| --- | --- |
| `/` | Jump straight into play (Graybox Rescue) |
| `/?mission=nightingale` | Straight into Nightingale (add `&insertion=service` for the side entrance) |
| `/src/ui/index.html` | The operator's desk: pick a contract, brief, load out, deploy, get paid |

Click the game to lock the mouse. Esc pauses and opens settings.

## Controls

| Input | Action |
| --- | --- |
| **WASD**, **mouse** | Move and look |
| **Left click**, **R** | Fire, reload |
| **V** | Switch primary and secondary |
| **B** | Cycle fire modes |
| **Shift** (hold) | Slow-walk (quietest) |
| **C** | Crouch (quieter than walking) |
| **Q / E** | Lean left / right |
| **Space** | Vault |
| **F** | Use a door quietly, free a hostage |
| **X** | Kick a door (loud) |

Bindings can be changed in settings. Development keys: **F4** god mode, **F3** position
readout, **F2** / **F7** spawn a guard ahead, facing away / facing you, **F6** clear guards, **F8** jump
between map anchors, **R** restart after death.

## Development

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Serve the built `dist/` |
| `npm test` | Fast test tier (a few seconds) |
| `npm run test:full` | Fast tier plus the whole-mission and multi-floor simulations |

The game logic in `src/game/` has no DOM or WebGL, so the real game runs headless under
`node --test`. Tests cover rules (hearing, alerts, objectives, damage, progression), not feel
or rendering; feel gets checked by playing. Every tunable number lives in `src/config/`.

### Where things are

| Path | Contents |
| --- | --- |
| `src/game/` | Game creation, the fixed 60 Hz loop, event bus and mission runner |
| `src/browser/` | Browser mission shell: Three.js scene runtime, HUD bridge, pause menu and session loop |
| `src/types/` | Shared TypeScript data contracts and event map across modules |
| `src/enemies/`, `src/stealth/` | Guards, civilians, compound director, locomotion, hostage escort and compound alert |
| `src/player/`, `src/weapons/` | Movement, health, footsteps, weapons and noise |
| `src/world/`, `src/mapgraph/` | Collision, navigation, doors, and building maps from room graphs |
| `src/ui/`, `src/progression/` | HUD, the operator's desk, briefing and debrief, economy and saves |
| `src/config/` | All tuning: speeds, damage, hearing radii, prices, missions and maps |
| `tests/` | Fast tests; `tests/slow/` holds the heavy simulations |

### Docs

- [Design overview](docs/DESIGN.md), with links to stealth, gear, maps, progression and the hub
- [Architecture](docs/ARCHITECTURE.md) and [type contracts](src/types/index.ts) between modules
- [Milestones](docs/MILESTONES.md) for what's done and what's next

## Credits

Outside assets are free and listed with their licenses in [CREDITS.md](CREDITS.md). The weapon
models are by [notcplkerry](https://sketchfab.com/notcplkerry) under CC BY 4.0.
