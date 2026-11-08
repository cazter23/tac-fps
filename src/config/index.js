// One import for all config. Systems take what they need from this at build time.
import { game } from './game.js';
import { render } from './render.js';
import { feel } from './feel.js';
import { controls } from './controls.js';
import { weapons } from './weapons.js';
import { enemies } from './enemies.js';
import { audio } from './audio.js';
import { progression } from './progression.js';
import { missions } from './missions/index.js';

export const config = { game, render, feel, controls, weapons, enemies, audio, progression, missions };
