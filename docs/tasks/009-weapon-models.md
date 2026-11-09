# 009 — First real weapon models (rifle and pistol)

**Status:** Waiting for the integration milestone to merge (it changed the view model for
weapon switching). After that, it can run any time, in parallel with other tasks; it touches
only weapon assets and the first-person view model.
**Size:** small to medium. **Agent:** Claude Code on Sonnet.

## Why

The first visible step away from gray boxes. The asset pipeline was built in M1 for exactly
this (glTF loader, gray-box fallback, licence checklist) and has never been used.

## Read first

`docs/ASSETS.md` (sources, licence rules, the Blender fix-up checklist), `CREDITS.md`,
`src/config/assets.js`, `src/assets/models.js`, `src/weapons/viewModel.js`,
`src/config/weapons.js`, and the art direction in `docs/PLAYBOOK.md` (stylized low-poly, night).

## Do

1. **Find two matching CC0 (or CC-BY) low-poly models:** an AR-15/M4-style carbine for
   `rifle-basic` and a compact polymer pistol for `pistol-basic`. They must match each other
   in style and detail (ideally the same pack or artist). Good places to look: Kenney,
   Quaternius, Poly Pizza (check each model's licence individually). Follow every licence rule
   in ASSETS.md, including no brand names or logos visible on screen.
   - If you can't download files in this environment, stop after picking: list 2-3 candidate
     pairs with direct links, licences and why they match, and the owner downloads them into
     `public/assets/weapons/`. Then continue from step 2.
2. **Fit each model** per the ASSETS.md checklist: metres, grip origin, barrel along the agreed
   axis, a `muzzle` node for the flash, a `mag` object if present. Set scale, rotation, offset and
   muzzle in `config/assets.js`. Stay within the polygon and texture budgets in ASSETS.md.
3. **Check the first-person view** for both weapons: idle, ADS if it exists, firing (the flash at
   the muzzle), reload, and the weapon switch. Nothing clips into the camera at normal FOV or
   at the settings' FOV extremes.
4. Add each asset to `CREDITS.md` (one row per asset, before committing it). Keep the gray-box
   fallback working when a file is missing (test it).
5. `playtest-prep`: a short checklist (switch weapons, fire, reload, lean) and screenshots
   described in the DEVLOG.

## Design checks

- Both guns look like they belong to the same game and to this game's night, low-poly look.
- The muzzle flash comes from the barrel tip on both.
- Removing a model file falls back to the gray box without errors.
- Every asset has a licence row in CREDITS.md; no brand names or logos visible.
