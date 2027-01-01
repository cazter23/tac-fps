// Aggregated simulation & 3D game-entry config. Systems take what they need from this at build time.
// Operations-desk, hub, audio-bank, settings, and dev-preview configs (contracts.ts, hub.ts, intel.ts,
// codename.ts, loadout.ts, scoring.ts, settings.ts, audioBank.ts, audioDemo.ts, uiPreview.ts) are
// imported directly by their feature pages so Vite keeps entry chunks lean.
import { game } from './game.ts';
import { render } from './render.ts';
import { feel } from './feel.ts';
import { controls } from './controls.ts';
import { ai } from './ai.ts';
import { weapons, defaultWeaponId } from './weapons.ts';
import { enemies, civilians } from './enemies.ts';
import { audio } from './audio.ts';
import { progression } from './progression.ts';
import { missions } from './missions/index.ts';
import { maps } from './maps/index.ts';
import { mapGraph } from './mapGraph.ts';
import { assets } from './assets.ts';
import { nav } from './nav.ts';
import { recon } from './recon.ts';
import { worldBuild } from './worldBuild.ts';
import { stealth } from './stealth.ts';

export const config = {
  game, render, feel, controls, weapons, defaultWeaponId, ai, enemies, civilians, audio, progression, missions, maps, mapGraph, assets, nav, recon, worldBuild, stealth,
};
