import type { TestContext } from 'node:test';

// Explicit, grep-auditable escape for negative-validation tests that pass malformed shapes.
export function asInvalid<T>(value: unknown): T {
  return value as T;
}

const originalGlobals = new WeakMap<TestContext, Map<PropertyKey, PropertyDescriptor | undefined>>();

// Replaces a property on globalThis for the duration of a test and restores it via t.after().
export function stubGlobal(t: TestContext, key: PropertyKey, value: unknown): void {
  const existing = originalGlobals.get(t);
  const saved = existing ?? new Map<PropertyKey, PropertyDescriptor | undefined>();
  if (!existing) originalGlobals.set(t, saved);

  const firstForKey = !saved.has(key);
  const original = firstForKey
    ? Object.getOwnPropertyDescriptor(globalThis, key)
    : saved.get(key);

  Object.defineProperty(globalThis, key, {
    value,
    writable: true,
    configurable: true,
    enumerable: original?.enumerable ?? true,
  });

  if (firstForKey) {
    saved.set(key, original);
    t.after(() => {
      saved.delete(key);
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
}
