import type { StorageAdapter } from '../types/index.ts';

export interface JsonStorage {
  read(): unknown;
  write(value: unknown): void;
}

const browserStorage: StorageAdapter = {
  getItem: (key: string) => globalThis.localStorage.getItem(key),
  setItem: (key: string, value: string) => globalThis.localStorage.setItem(key, value),
};

export function createJsonStorage(key: string, storage: StorageAdapter = browserStorage): JsonStorage {
  return {
    read(): unknown {
      try {
        return JSON.parse(storage.getItem(key) as string);
      } catch {
        return null;
      }
    },
    write(value: unknown): void {
      storage.setItem(key, JSON.stringify(value));
    },
  };
}
