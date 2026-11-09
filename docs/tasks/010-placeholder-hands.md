# 010 — Placeholder first-person hands (gloved, no rig)

**Status:** Ready. Do it in the **task 009 session, on its `weapon-models` branch**, after the gun
models are fitted and before integrating, so 009 and 010 land together.
**Size:** small. **Agent:** whoever is running 009.

## Why

With real gun models the gun visibly floats in the air. Real animated first-person arms belong
to the look-and-feel phase (rigged arms with reload, switch and lean animations). Until then,
simple gloved hands make the view read as a person holding a gun.

## Do

1. **Code-built hands and forearms** (view-only, browser side, in or next to
   `src/weapons/viewModel.js`): low-poly gloved hands plus a short forearm and sleeve, made from
   simple shapes in the game's stylized night look (dark gloves, a muted sleeve colour). Colours,
   sizes and positions go in config.
2. **Attach per weapon:** the firing hand on the grip, the support hand on the handguard (rifle)
   or wrapped under the grip (pistol). Use named nodes in the models if they exist, otherwise
   per-weapon offsets in `config/assets.js`. The hands move with the gun: recoil, sway, lean, ADS
   if it exists.
3. **Fake the animations** with the classic trick: on reload, the gun and hands dip down and out of
   view, then come back up, timed to the reload duration. On weapon switch, lower and raise. No
   finger or hand animation.
4. **Check:** no clipping into the camera at normal FOV or the settings' FOV extremes, both
   weapons, idle, firing, reload, switch, lean left and right. Gray-box guns (missing model file)
   still get hands, or the hands hide cleanly; either is fine, but no errors.
5. Add a line to the DEVLOG noting these are placeholders, to be replaced by rigged arms in the
   look-and-feel phase.

## Out of scope

Rigged or animated arms, finger poses, a third-person or full first-person body, shadows from
the arms.

## Design checks

- The gun no longer looks like it's floating; it reads as held by two hands.
- Reloading and switching weapons visibly happen (dip and raise), timed to the real durations.
- Nothing clips into the camera at any FOV setting.
