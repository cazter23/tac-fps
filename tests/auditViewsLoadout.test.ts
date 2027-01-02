import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import { config } from '../src/config/index.ts';
import { progression } from '../src/config/progression.ts';
import { createCivilianView } from '../src/enemies/civilianView.ts';
import { createEnemyView } from '../src/enemies/enemyView.ts';
import type { Game, GameConfig } from '../src/game/createGame.ts';
import type { ProgressionState } from '../src/types/index.ts';
import {
  catalogDetails,
  createGearRow,
  createPerksSection,
  createSimulationFieldset,
  createWeaponSelect,
  refreshGearRow,
  unlockNote,
  type GearRowRefresh,
} from '../src/ui/loadoutControls.ts';
import { makeHeadlessGame, testMap } from './helpers/headlessGame.ts';
import { stubGlobal } from './helpers/typing.ts';

function customGame(renderOverrides: Partial<GameConfig['render']>): Game {
  const customConfig: GameConfig = {
    ...config,
    render: { ...config.render, ...renderOverrides },
  };
  return makeHeadlessGame({ config: customConfig, map: testMap() });
}

function close(actual: number, expected: number, epsilon = 1e-9): void {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} should be close to ${expected}`);
}

test('enemyView reads figure tuning from config.render.enemyFigure', () => {
  const base = config.render.enemyFigure;
  const figure = {
    ...base,
    radius: 0.42,
    bodyLength: 1.4,
    bodyY: 1.05,
    headRadius: 0.21,
    headY: 1.95,
    headColor: 0x123456,
    spottingColor: 0xabcdef,
    stateColors: {
      ...base.stateColors,
      idle: 0x101010,
      patrol: 0x202020,
      alert: 0x303030,
      dead: 0x404040,
    },
    tracerColor: 0xfedcba,
    tracerSeconds: 0.2,
    tracerOriginDrop: 0.5,
    flashColor: 0x00ff00,
    flashIntensity: 11,
    flashDistance: 8,
    flashSeconds: 0.1,
    fallSpeed: 2,
    fallLift: 0.7,
  };
  const g = customGame({ enemyFigure: figure });
  const enemy = g.enemies.spawn({ position: { x: 1, y: 0, z: -4 } });
  const scene = new THREE.Scene();
  const view = createEnemyView(scene, g);

  assert.equal(scene.children.length, 1);
  const group = scene.children[0];
  const body = group.children[0];
  const head = group.children[1];
  assert.ok(body instanceof THREE.Mesh);
  assert.ok(head instanceof THREE.Mesh);
  assert.ok(body.geometry instanceof THREE.CapsuleGeometry);
  assert.ok(head.geometry instanceof THREE.SphereGeometry);
  assert.ok(body.material instanceof THREE.MeshLambertMaterial);
  assert.ok(head.material instanceof THREE.MeshLambertMaterial);
  assert.equal(body.geometry.parameters.radius, figure.radius);
  assert.equal(body.geometry.parameters.length, figure.bodyLength);
  assert.equal(head.geometry.parameters.radius, figure.headRadius);
  assert.equal(body.position.y, figure.bodyY);
  assert.equal(head.position.y, figure.headY);
  assert.equal(body.material.color.getHex(), figure.stateColors.idle);
  assert.equal(head.material.color.getHex(), figure.headColor);

  let flash: THREE.PointLight | undefined;
  group.traverse(object => { if (object instanceof THREE.PointLight) flash = object; });
  assert.ok(flash instanceof THREE.PointLight);
  assert.equal(flash.color.getHex(), figure.flashColor);
  assert.equal(flash.distance, figure.flashDistance);
  assert.equal(flash.intensity, 0);

  enemy.state = 'patrol';
  view.update(0.016);
  assert.equal(body.material.color.getHex(), figure.stateColors.patrol);

  enemy.state = 'alert';
  enemy.reaction.update(true, 0.001);
  view.update(0.016);
  assert.equal(body.material.color.getHex(), figure.spottingColor);

  g.events.emit('enemy-shot', {
    enemyId: enemy.id,
    origin: { x: 0, y: 1, z: 0 },
    dir: { x: 0, y: 0, z: -1 },
    end: { x: 0, y: 1, z: -4 },
    hitPlayer: false,
  });
  assert.equal(flash.intensity, figure.flashIntensity);
  const lines = scene.children.filter((object): object is THREE.Line => object instanceof THREE.Line);
  assert.equal(lines.length, 1);
  const line = lines[0];
  assert.ok(line.material instanceof THREE.LineBasicMaterial);
  assert.equal(line.material.color.getHex(), figure.tracerColor);
  const positions = line.geometry.attributes.position;
  close(positions.getY(0), 1 - figure.tracerOriginDrop);

  view.update(0.05);
  assert.equal(flash.intensity, figure.flashIntensity, 'flash still lit inside its custom duration');
  assert.equal(scene.children.filter(object => object instanceof THREE.Line).length, 1, 'tracer still alive inside its custom lifetime');
  view.update(0.06);
  assert.equal(flash.intensity, 0, 'flash turns off after config.flashSeconds');
  assert.equal(scene.children.filter(object => object instanceof THREE.Line).length, 1);
  view.update(0.1);
  assert.equal(scene.children.filter(object => object instanceof THREE.Line).length, 0, 'tracer expires after config.tracerSeconds');

  enemy.alive = false;
  enemy.state = 'dead';
  enemy.position.y = 2;
  view.update(0.25);
  close(group.rotation.x, -(0.25 * figure.fallSpeed) * (Math.PI / 2));
  close(group.position.y, 2 + figure.fallLift * (0.25 * figure.fallSpeed));
  assert.equal(body.material.color.getHex(), figure.stateColors.dead);
  view.dispose();
});

test('civilianView reads figure tuning from config.render.civilianFigure', () => {
  const base = config.render.civilianFigure;
  const figure = {
    ...base,
    radius: 0.33,
    bodyLength: 1.3,
    bodyY: 0.95,
    headRadius: 0.19,
    headY: 1.72,
    headColor: 0x654321,
    fallSpeed: 2,
    fallLift: 0.9,
  };
  const g = customGame({ civilianFigure: figure });
  const civilian = g.civilians.spawn({ position: { x: 2, y: 1, z: -3 } });
  const scene = new THREE.Scene();
  const view = createCivilianView(scene, g);

  assert.equal(scene.children.length, 1);
  const group = scene.children[0];
  const body = group.children[0];
  const head = group.children[1];
  assert.ok(body instanceof THREE.Mesh);
  assert.ok(head instanceof THREE.Mesh);
  assert.ok(body.geometry instanceof THREE.CapsuleGeometry);
  assert.ok(head.geometry instanceof THREE.SphereGeometry);
  assert.ok(head.material instanceof THREE.MeshLambertMaterial);
  assert.equal(body.geometry.parameters.radius, figure.radius);
  assert.equal(body.geometry.parameters.length, figure.bodyLength);
  assert.equal(head.geometry.parameters.radius, figure.headRadius);
  assert.equal(body.position.y, figure.bodyY);
  assert.equal(head.position.y, figure.headY);
  assert.equal(head.material.color.getHex(), figure.headColor);

  civilian.alive = false;
  civilian.state = 'dead';
  view.update(0.25);
  const fall = 0.25 * figure.fallSpeed;
  close(group.rotation.x, -fall * (Math.PI / 2));
  close(group.position.y, 1 + figure.fallLift * fall);
  view.dispose();
});

test('unlockNote formats unmet operation requirements and award fallback', () => {
  const lockedState: ProgressionState = { ...progression.startingProfile, tierUnlocked: 1, completedOps: [] };
  assert.equal(
    unlockNote(lockedState, { tier: 1, operationRequirements: { ops: 1 } }),
    'Complete 1 distinct ops (0/1)',
  );
  assert.equal(
    unlockNote(lockedState, { tier: 3, operationRequirements: { cleanClears: 2 } }),
    'Reach tier 3 · Clear 2 distinct ops cleanly (0/2)',
  );
  assert.equal(
    unlockNote(lockedState, { tier: 1, operationRequirements: {} }),
    'Awarded at debrief',
  );
});

type MockChild = MockElement | string;

class MockElement {
  tagName: string;
  children: MockChild[];
  textContent: string;
  className: string;
  attributes: Map<string, string>;
  listeners: Map<string, (...args: unknown[]) => void>;
  classes: Set<string>;
  hidden: boolean;
  disabled: boolean;
  type: string;
  min: string;
  max: string;
  value: string;
  selectedIndex: number;
  focused: boolean;
  classList: {
    toggle: (name: string, force?: boolean) => void;
    contains: (name: string) => boolean;
  };

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.textContent = '';
    this.className = '';
    this.attributes = new Map();
    this.listeners = new Map();
    this.classes = new Set();
    this.hidden = false;
    this.disabled = false;
    this.type = '';
    this.min = '';
    this.max = '';
    this.value = '';
    this.selectedIndex = 0;
    this.focused = false;
    this.classList = {
      toggle: (name: string, force?: boolean) => {
        if (force) this.classes.add(name);
        else this.classes.delete(name);
      },
      contains: (name: string) => this.classes.has(name),
    };
  }

  append(...children: MockChild[]): void {
    this.children.push(...children);
  }

  replaceChildren(...children: MockChild[]): void {
    this.children = [...children];
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value));
  }

  getAttribute(name: string): string | undefined {
    return this.attributes.get(name);
  }

  addEventListener(name: string, fn: (...args: unknown[]) => void): void {
    this.listeners.set(name, fn);
  }

  focus(): void {
    this.focused = true;
  }

  get valueAsNumber(): number {
    return Number(this.value);
  }
}

function asMock(node: unknown): MockElement {
  if (!(node instanceof MockElement)) {
    throw new assert.AssertionError({ message: 'Expected MockElement' });
  }
  return node;
}

function withMockDocument(t: TestContext): void {
  stubGlobal(t, 'document', { createElement: (tag: string) => new MockElement(tag) });
}

function textOf(node: MockChild): string {
  if (typeof node === 'string') return node;
  return (node.textContent ?? '') + node.children.map(textOf).join(' ');
}

function findByTag(node: MockChild, tagName: string): MockElement | undefined {
  if (typeof node === 'string') return undefined;
  if (node.tagName === tagName) return node;
  for (const child of node.children) {
    const found = findByTag(child, tagName);
    if (found) return found;
  }
  return undefined;
}

test('loadoutControls DOM builders preserve weapon and perk markup', t => {
  withMockDocument(t);

  const primary = createWeaponSelect('Primary weapon', 'primary', 'rifle-basic', new Set(['rifle-basic']), new Set());
  assert.equal(primary.field.className, 'weapon-field');
  assert.equal(primary.select.children.length, 2);
  const placeholder = asMock(primary.select.children[0]);
  assert.equal(placeholder.value, '');
  assert.equal(placeholder.disabled, true);
  const rifleOption = asMock(primary.select.children[1]);
  assert.equal(rifleOption.value, 'rifle-basic');
  assert.equal(rifleOption.disabled, false);
  assert.match(rifleOption.textContent, /Carbine · 3 pts$/);

  const secondary = createWeaponSelect(
    'Secondary weapon',
    'secondary',
    'pistol-basic',
    new Set(),
    new Set(['pistol-basic']),
  );
  const pistolOption = asMock(secondary.select.children[1]);
  assert.equal(pistolOption.value, 'pistol-basic');
  assert.equal(pistolOption.disabled, true);
  assert.match(pistolOption.textContent, /Requires starter gear ownership/);
  assert.match(pistolOption.textContent, /Prohibited on this operation/);

  const detailsNode = asMock(catalogDetails('Name', 'Description', 'Note'));
  assert.equal(detailsNode.tagName, 'SPAN');
  assert.match(textOf(detailsNode), /Name/);
  assert.match(textOf(detailsNode), /Description/);
  assert.match(textOf(detailsNode), /Note/);

  const unlockedState: ProgressionState = { ...progression.startingProfile, unlockedPerks: ['hold-breath'] };
  const perks = asMock(createPerksSection(unlockedState));
  assert.equal(perks.tagName, 'SECTION');
  assert.equal(perks.className, 'panel');
  const heading = findByTag(perks, 'H2');
  assert.ok(heading);
  assert.equal(heading.textContent, 'Perks');
  const list = findByTag(perks, 'UL');
  assert.ok(list);
  assert.equal(list.children.length, Object.keys(progression.perks).length);
  const holdBreath = asMock(list.children[0]);
  assert.equal(holdBreath.className, '');
  assert.match(textOf(holdBreath), /Unlocked/);
  const stunKick = asMock(list.children[1]);
  assert.equal(stunKick.className, 'unavailable');
  assert.match(textOf(stunKick), /Complete 2 distinct ops/);
});

test('loadoutControls gear row and simulation fieldset preserve state labels and usage rules', t => {
  withMockDocument(t);

  const simulation = createSimulationFieldset({ success: { label: 'Success' }, failed: { label: 'Failed' } });
  assert.equal(simulation.fieldset.className, 'panel preview-simulation');
  assert.equal(simulation.outcome.children.length, 2);
  const firstOutcome = asMock(simulation.outcome.children[0]);
  assert.equal(firstOutcome.value, 'success');
  assert.equal(firstOutcome.textContent, 'Success');
  assert.ok(simulation.usage.size > 0, 'consumable usage inputs are created when outcomes are shown');
  assert.equal(simulation.usage.has('flashbang'), true);

  let quantityChanges = 0;
  const gadget = progression.gear.flashbang;
  const { row, gearRow } = createGearRow('flashbang', gadget, {
    onQuantityChange: () => { quantityChanges += 1; },
    onPurchase: () => {},
  });
  assert.equal(row.className, 'gear-row');
  assert.equal(gearRow.remove.getAttribute('aria-label'), 'Remove Flashbang');
  assert.equal(gearRow.add.getAttribute('aria-label'), 'Add Flashbang');

  const state: ProgressionState = {
    ...progression.startingProfile,
    currency: 500,
    unlockedGear: [...progression.startingProfile.unlockedGear, 'flashbang'],
    consumableStock: { flashbang: 2 },
  };
  const usage = { input: new MockElement('input'), field: new MockElement('label') };
  refreshGearRow(gearRow, {
    state,
    restricted: new Set(),
    quantities: new Map([['flashbang', 0]]),
    gadgetsUsed: 0,
    gadgetSlots: 1,
    usage: usage as unknown as GearRowRefresh['usage'],
    outcomeValue: 'success',
  });
  assert.equal(gearRow.purchase.textContent, 'Restock Flashbang · 75 credits');
  assert.equal(gearRow.purchase.hidden, false);
  assert.equal(gearRow.purchase.disabled, false);
  assert.equal(gearRow.remove.disabled, true);
  assert.equal(gearRow.add.disabled, false);
  assert.equal(asMock(gearRow.label).classes.has('unavailable'), false);
  assert.equal(usage.field.hidden, true);
  assert.equal(usage.input.disabled, true);

  usage.input.value = '9';
  refreshGearRow(gearRow, {
    state,
    restricted: new Set(),
    quantities: new Map([['flashbang', 1]]),
    gadgetsUsed: 1,
    gadgetSlots: 1,
    usage: usage as unknown as GearRowRefresh['usage'],
    outcomeValue: 'success',
  });
  assert.equal(gearRow.quantity.textContent, '1');
  assert.equal(gearRow.remove.disabled, false);
  assert.equal(gearRow.add.disabled, true, 'no free gadget slot');
  assert.equal(usage.field.hidden, false);
  assert.equal(usage.input.disabled, false);
  assert.equal(usage.input.max, '1');
  assert.equal(usage.input.value, '1');
  assert.equal(quantityChanges, 0);
});
