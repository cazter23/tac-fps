import { readdir } from 'node:fs/promises';
import test from 'node:test';

const ui = new URL('../src/ui/', import.meta.url);
const modules = (await readdir(ui, { recursive: true })).filter(name => name.endsWith('.js') || name.endsWith('.ts'));
for (const name of modules) {
  test('imports UI module in Node: ' + name, async () => {
    await import(new URL(name.replaceAll('\\', '/'), ui).href);
  });
}
