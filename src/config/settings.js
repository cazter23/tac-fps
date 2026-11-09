import { render } from './render.js';

const volumeSlider = { min: 0, max: 1, step: 0.01 };

export const settingsConfig = {
  storageKey: 'tac-fps.settings',
  visibleBindingSlots: 2,
  sliders: {
    mouseSensitivity: { min: 0.0002, max: 0.01, step: 0.0001 },
    fov: { min: 50, max: 110, step: 1 },
    volume: volumeSlider,
    effectsVolume: volumeSlider,
    ambienceVolume: volumeSlider,
  },
  defaults: {
    mouseSensitivity: 0.0022, // radians per mouse pixel
    invertY: false,
    fov: render.fov, // vertical degrees
    volume: 1,
    effectsVolume: 1,
    ambienceVolume: 1,
    leanMode: 'hold',
    crouchMode: 'toggle',
    keybindings: {}, // overrides only; defaults live in controls.js
  },
};
