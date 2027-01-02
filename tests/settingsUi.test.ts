import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createSettings, type SettingsStore } from '../src/settings/settings.ts';
import type { KeyBindings } from '../src/types/index.ts';
import { mountSettings } from '../src/ui/settings.ts';
import { stubGlobal } from './helpers/typing.ts';

type TestChild = TestElement | string;

class TestElement extends EventTarget {
  children: TestChild[] = [];
  attributes = new Map<string, string>();

  append(...children: TestChild[]): void { this.children.push(...children); }
  replaceChildren(...children: TestChild[]): void { this.children = children; }
  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  get options(): TestChild[] { return this.children; }
  focus(): void {}

  findByLabel(pattern: RegExp): TestElement | undefined {
    if (pattern.test(this.attributes.get('aria-label') ?? '')) return this;
    for (const child of this.children) {
      if (child instanceof TestElement) {
        const match = child.findByLabel(pattern);
        if (match) return match;
      }
    }
    return undefined;
  }

  press(code: string): void {
    this.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  }

  click(): void { this.dispatchEvent(new Event('click')); }
}

function setup(t: TestContext, keybindings: KeyBindings = {}): { root: TestElement; settings: SettingsStore } {
  stubGlobal(t, 'document', { createElement: () => new TestElement() });

  const values = new Map<string, string>();
  const settings = createSettings({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  });
  settings.updateSettings({ keybindings });
  const root = new TestElement();
  mountSettings(root as unknown as HTMLElement, { settings });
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

  const remove = root.findByLabel(/^Remove Slow walk binding 2/);
  assert.ok(remove);
  remove.click();
  assert.deepEqual(settings.getSettings().keybindings['slow-walk'], ['KeyZ']);
  assert.ok(root.findByLabel(/^Slow walk binding 2, Unbound$/));
});
