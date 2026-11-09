import { settingsConfig } from '../config/settings.js';
import { createJsonStorage } from '../progression/storage.js';
import { findBindingConflicts, normalizeBindingOverrides, resolveBindings } from './bindings.js';

const { defaults, sliders, storageKey } = settingsConfig;

function bindingConflicts(overrides) {
  return findBindingConflicts(resolveBindings(overrides));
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
  next.keybindings = normalizeBindingOverrides(saved?.keybindings);
  return next;
}

export function createSettings(storage) {
  const record = createJsonStorage(storageKey, storage);

  function getSettings() {
    const next = normalizeSettings(record.read());
    if (bindingConflicts(next.keybindings).length) next.keybindings = {};
    return next;
  }

  function updateSettings(patch) {
    const next = normalizeSettings({ ...getSettings(), ...patch });
    const [conflict] = bindingConflicts(next.keybindings);
    if (conflict) {
      throw new RangeError(`${conflict.code} is assigned to ${conflict.actions.join(' and ')}.`);
    }
    record.write(next);
    return next;
  }

  function resetBindings() {
    return updateSettings({ keybindings: defaults.keybindings });
  }

  return { getSettings, updateSettings, resetBindings };
}

export const { getSettings, updateSettings, resetBindings } = createSettings();
