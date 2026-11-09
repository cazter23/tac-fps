import { controls } from '../config/controls.js';
import { settingsConfig } from '../config/settings.js';
import { createJsonStorage } from '../progression/storage.js';

const { defaults, sliders, storageKey } = settingsConfig;

function isInputCode(code) {
  if (typeof code !== 'string' || code === 'Unidentified' || code === 'Escape') return false;
  if (code.startsWith('Mouse')) return /^Mouse[0-4]$/.test(code);
  return /^[A-Z][A-Za-z0-9]+$/.test(code);
}

function normalizeOverrides(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value)
    .filter(([action, codes]) => Object.hasOwn(controls, action)
      && Array.isArray(codes) && codes.every(isInputCode))
    .map(([action, codes]) => [action, [...new Set(codes)]]));
}

function normalizeSettings(saved) {
  const next = { ...defaults };
  for (const [name, { min, max }] of Object.entries(sliders)) {
    const value = saved?.[name];
    if (Number.isFinite(value)) next[name] = Math.min(max, Math.max(min, value));
  }
  if (typeof saved?.invertY === 'boolean') next.invertY = saved.invertY;
  for (const name of ['leanMode', 'crouchMode']) {
    if (saved?.[name] === 'hold' || saved?.[name] === 'toggle') next[name] = saved[name];
  }
  next.keybindings = normalizeOverrides(saved?.keybindings);
  return next;
}

export function createSettings(storage) {
  const record = createJsonStorage(storageKey, storage);

  function getSettings() {
    return normalizeSettings(record.read());
  }

  function updateSettings(patch) {
    const next = normalizeSettings({ ...getSettings(), ...patch });
    record.write(next);
    return next;
  }

  return { getSettings, updateSettings };
}

export const { getSettings, updateSettings } = createSettings();
