import { render } from './render.js';

export const settingsConfig = {
  storageKey: 'tac-fps.settings',
  sliders: {
    mouseSensitivity: { min: 0.0002, max: 0.01, step: 0.0001 },
    fov: { min: 50, max: 110, step: 1 },
    volume: { min: 0, max: 1, step: 0.01 },
  },
  defaults: {
    mouseSensitivity: 0.0022, // radians per mouse pixel
    invertY: false,
    fov: render.fov, // vertical degrees
    volume: 1,
    leanMode: 'hold',
    crouchMode: 'toggle',
    keybindings: {}, // overrides only; defaults live in controls.js
  },
};
