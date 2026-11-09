const browserStorage = {
  getItem: key => globalThis.localStorage.getItem(key),
  setItem: (key, value) => globalThis.localStorage.setItem(key, value),
};

export function createJsonStorage(key, storage = browserStorage) {
  return {
    read() {
      try {
        return JSON.parse(storage.getItem(key));
      } catch {
        return null;
      }
    },
    write(value) {
      storage.setItem(key, JSON.stringify(value));
    },
  };
}
