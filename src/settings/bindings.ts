import { controls } from '../config/controls.ts';
import type { BindingConflict, KeyBindings } from '../types/index.ts';

export function isInputCode(code: unknown): boolean {
  if (typeof code !== 'string' || code === 'Unidentified' || code === 'Escape') return false;
  if (code.startsWith('Mouse')) return /^Mouse[0-4]$/.test(code);
  return /^[A-Z][A-Za-z0-9]+$/.test(code);
}

export function normalizeBindingOverrides(value: unknown): KeyBindings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .filter(([action, codes]) => Object.hasOwn(controls, action)
      && Array.isArray(codes) && Array.from(codes).every(isInputCode))
    .map(([action, codes]) => [action, [...new Set(codes as string[])]]));
}

export function resolveBindings(overrides: unknown): KeyBindings {
  const valid = normalizeBindingOverrides(overrides);
  const bindings = Object.fromEntries(Object.entries(controls)
    .map(([action, defaults]) => [action, valid[action] ?? [...defaults]])) as KeyBindings;
  // Existing custom bindings take precedence over the newly introduced default.
  if (!Object.hasOwn(valid, 'switch-weapon')) {
    const assigned = new Set(Object.values(valid).flat());
    bindings['switch-weapon'] = bindings['switch-weapon']!.filter(code => !assigned.has(code));
  }
  return bindings;
}

export function findBindingConflicts(bindings: KeyBindings): BindingConflict[] {
  const owners = new Map<string, string[]>();
  for (const [action, codes] of Object.entries(bindings)) {
    for (const code of new Set(codes)) {
      if (!owners.has(code)) owners.set(code, []);
      owners.get(code)!.push(action);
    }
  }
  return [...owners].filter(([, actions]) => (actions as string[]).length > 1)
    .map(([code, actions]) => ({ code, actions: actions as string[] }));
}
