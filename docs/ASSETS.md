# Assets

How outside art and sound get into the game. **Budget: $0.** Everything here is free, and
every asset's license is checked and recorded in `CREDITS.md` *before* it's committed.

## What's an asset and what stays code

| Thing | Source | Why |
|---|---|---|
| Buildings, walls, doors, props | **Code** (map data → boxes, `world/`) | Low-poly night look; levels stay data. Better materials/lighting later. |
| Guns in your hands | **Models** (`.glb`) | The most-looked-at object in an FPS; "real guns" need real shapes. |
| Gunshots, reloads, doors, footsteps | **Sound files** | Biggest feel-per-effort win in the game. |
| Enemies, civilians | Models, later | Box bodies are fine through the gray box. |
| Effects (muzzle flash, hit marks) | Code | Cheap and good enough procedurally. |

Pick **one low-poly look** and only take assets that match it. Mixed free-asset styles
are the main risk of a $0 budget; fewer, consistent guns beat many mismatched ones.

## Where to find free assets

- **Models:** Sketchfab (filter *Downloadable* + a CC license), Poly Pizza, Quaternius and
  Kenney (CC0), itch.io (filter *Free*, tag *low-poly*, *weapons*, *3D*).
- **Sound:** freesound.org (filter CC0 where possible), the free Sonniss "GDC Game Audio
  Bundle" (royalty-free, no credit needed — keep their license text).
- **Tools:** Blender (models), Audacity (sounds).

## License rules

- **CC0 / public domain:** use freely. Still list it in `CREDITS.md` (so we know where it came from).
- **CC-BY:** fine — must credit the author in `CREDITS.md` (name, link, license).
- **Avoid -ND (no derivatives):** we have to rescale/re-orient/split models, which is a derivative.
- **Avoid -NC (non-commercial)** unless we're sure the game will never be sold.
- **Web catch:** in a browser game anyone can download the model files from the build.
  Skip any license that forbids distributing the raw files (common in "store" EULAs).
- **Real guns:** realistic shapes are normal; avoid brand names in what the player sees
  (`name` in `config/weapons.ts` — e.g. "Carbine", not a manufacturer's model name).
  Weapon *ids* are internal and can be anything.

## Gun model pipeline

1. **Download** the model; note author, URL, license.
2. **Fix it up in Blender** (once, so the code needs no special cases):
   - real-world scale in **metres** (a carbine is ~0.75–0.9 m long), apply scale;
   - **origin at the grip** (where the hand holds it);
   - **barrel pointing along Blender +Y** (the glTF exporter turns that into −Z, our forward);
   - add an **Empty named `muzzle`** at the barrel tip (the flash goes there);
   - name the magazine object **`mag`** (for a code-driven reload animation later);
   - budget: **3k–15k triangles**, textures **≤ 1024 px**, file **≤ ~2 MB**.
3. **Export** glTF Binary (`.glb`), +Y up, apply modifiers, to
   `public/assets/weapons/<weapon-id>.glb`.
4. **Point the config at it:** `src/config/assets.ts` → `weapons['<weapon-id>'].model`.
   Nudge `offset` / `rotation` / `scale` there while looking at it in `npm run dev`.
   The hand position itself is `config/render.ts` → `viewModel.offset`.
5. **Credit it** in `CREDITS.md`, then commit the `.glb`, the config and the credit together.

If the file is missing or fails to load, the gray-box gun stays and the console warns —
the game never breaks or waits on art.

## How it fits the code

- Files live in **`public/assets/`** (`weapons/`, `audio/`, …) and are served as-is.
- **`src/config/assets.ts`** says which file each thing uses and how it's fitted.
- **`src/assets/models.ts`** (browser side) loads `.glb`/`.gltf` once and hands out clones.
- Only **views** load assets (`weapons/viewModel.ts` today). Game logic and tests never
  touch them, so the headless tests stay fast and browser-free.
- Synthesized Web Audio playback lives in `src/audio/`; optional recorded sound files can
  go in `public/assets/audio/` as `.mp3` or `.ogg`, mapped in `config/assets.ts`.
