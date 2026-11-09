import assert from 'node:assert/strict';
import test from 'node:test';
import { createSettings } from '../src/settings/settings.js';
import { mountSettings } from '../src/ui/settings.js';

class TestElement extends EventTarget {
  children = [];
  attributes = new Map();

  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  get options() { return this.children; }
  focus() {}

  findByLabel(pattern) {
    if (pattern.test(this.attributes.get('aria-label') ?? '')) return this;
    for (const child of this.children) {
      const match = child.findByLabel?.(pattern);
      if (match) return match;
    }
  }

  press(code) {
    this.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  }

  click() { this.dispatchEvent(new Event('click')); }
}

function setup(t, keybindings = {}) {
  globalThis.document = { createElement: () => new TestElement() };
  t.after(() => { delete globalThis.document; });

  const values = new Map();
  const settings = createSettings({
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  });
  settings.updateSettings({ keybindings });
  const root = new TestElement();
  mountSettings(root, { settings });
  return { root, settings };
}

test('the settings UI can unbind a single-binding action and bind it again', t => {
  const { root, settings } = setup(t);
  const remove = root.findByLabel(/^Remove Reload binding 1/);
  assert.ok(remove, 'Reload needs a remove control');
  remove.click();
  assert.deepEqual(settings.getSettings().keybindings.reload, []);

  const unbound = root.findByLabel(/^Reload binding 1, Unbound$/);
  assert.ok(unbound);
  unbound.click();
  unbound.press('KeyT');
  assert.deepEqual(settings.getSettings().keybindings.reload, ['KeyT']);
});

test('the settings UI restores a missing second binding without resetting the first', t => {
  const { root, settings } = setup(t, { 'slow-walk': ['KeyZ'] });
  const alternate = root.findByLabel(/^Slow walk binding 2, Unbound$/);
  assert.ok(alternate, 'Slow walk needs a second binding control');
  alternate.click();
  alternate.press('ShiftRight');
  assert.deepEqual(settings.getSettings().keybindings['slow-walk'], ['KeyZ', 'ShiftRight']);

  root.findByLabel(/^Remove Slow walk binding 2/).click();
  assert.deepEqual(settings.getSettings().keybindings['slow-walk'], ['KeyZ']);
  assert.ok(root.findByLabel(/^Slow walk binding 2, Unbound$/));
});
