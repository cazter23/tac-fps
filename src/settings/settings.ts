import { settingsConfig } from '../config/settings.ts';
import type { Settings, StorageAdapter } from '../types/index.ts';
import { createJsonStorage } from '../progression/storage.ts';
import { findBindingConflicts, normalizeBindingOverrides, resolveBindings } from './bindings.ts';
import type { BindingConflict } from '../types/index.ts';

export interface SettingsStore {
  getSettings(): Settings;
  updateSettings(patch: Partial<Settings>): Settings;
  resetBindings(): Settings;
}

const { defaults, sliders, storageKey } = settingsConfig;

type SliderKey = keyof typeof sliders;
type StanceKey = 'leanMode' | 'crouchMode';

function bindingConflicts(overrides: Settings['keybindings']): BindingConflict[] {
  return findBindingConflicts(resolveBindings(overrides));
}

function normalizeSettings(saved: unknown): Settings {
  const record = saved as Record<string, unknown> | null | undefined;
  const next: Settings = { ...defaults };
  for (const [name, { min, max }] of Object.entries(sliders) as [SliderKey, (typeof sliders)[SliderKey]][]) {
    const value = record?.[name];
    if (Number.isFinite(value)) next[name] = Math.min(max, Math.max(min, value as number));
  }
  if (typeof record?.invertY === 'boolean') next.invertY = record.invertY;
  for (const name of ['leanMode', 'crouchMode'] as StanceKey[]) {
    if (record?.[name] === 'hold' || record?.[name] === 'toggle') next[name] = record[name] as Settings[StanceKey];
  }
  next.keybindings = normalizeBindingOverrides(record?.keybindings);
  return next;
}

export function createSettings(storage?: StorageAdapter): SettingsStore {
  const record = createJsonStorage(storageKey, storage);

  function getSettings(): Settings {
    const next = normalizeSettings(record.read());
    if (bindingConflicts(next.keybindings).length) next.keybindings = {};
    return next;
  }

  function updateSettings(patch: Partial<Settings>): Settings {
    const next = normalizeSettings({ ...getSettings(), ...patch });
    const [conflict] = bindingConflicts(next.keybindings);
    if (conflict) {
      throw new RangeError(`${conflict.code} is assigned to ${conflict.actions.join(' and ')}.`);
    }
    record.write(next);
    return next;
  }

  function resetBindings(): Settings {
    return updateSettings({ keybindings: defaults.keybindings });
  }

  return { getSettings, updateSettings, resetBindings };
}

export const { getSettings, updateSettings, resetBindings } = createSettings();
