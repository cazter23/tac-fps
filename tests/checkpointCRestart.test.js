import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Scene } from 'three';
import { config } from '../src/config/index.js';
import { createEnemyView } from '../src/enemies/enemyView.js';
import { createEventBus } from '../src/game/events.js';
import { damagePlayer } from '../src/player/health.js';
import { createHitMarksView } from '../src/weapons/hitMarksView.js';
import { createScriptedInput, makeHeadlessGame, run, step, testMap } from './helpers/headlessGame.js';

test('standing still after death and restart does not produce footsteps', () => {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ input, map: testMap() });
  const steps = [];
  g.events.on('sound', sound => { if (sound.type === 'footstep') steps.push(sound); });
  input.hold('move-forward');
  run(g, 2);
  assert.ok(steps.length > 0);
  input.releaseAll();
  damagePlayer(g, g.health.max, 'test');
  input.tap('reload');
  step(g);
  const count = steps.length;
  run(g, 2);
  assert.equal(steps.length, count);
  assert.deepEqual(g.player.pos, { x: 0, y: 0, z: 0 });
});

test('F can close an open door while facing the swung leaf from inside', () => {
  const input = createScriptedInput();
  const map = {
    ...testMap(),
    doors: [{ id: 'door', x: 0, z: -1, width: 1, height: 2, thickness: 0.2, axis: 'x' }],
  };
  const g = makeHeadlessGame({ input, map });
  const [door] = g.doors.list;
  input.tap('interact');
  run(g, config.feel.doors.openSeconds + g.dt);
  assert.equal(door.angle, g.doors.maxAngle);
  g.player.respawn({ x: 0.1, y: 0, z: -1.85, yaw: Math.PI / 2 });
  input.tap('interact');
  step(g);
  assert.equal(door.open, false);
});

test('restart resets tick and time counters', () => {
  const g = makeHeadlessGame({ map: testMap() });
  step(g, 30);
  assert.ok(g.time > 0);
  g.restart();
  assert.equal(g.tick, 0);
  assert.equal(g.time, 0);
});

test('restart resets generated actor ids', () => {
  const g = makeHeadlessGame({ map: testMap() });
  const position = { x: 0, y: 0, z: -3 };
  const enemyId = g.enemies.spawn({ position }).id;
  const civilianId = g.civilians.spawn({ position }).id;
  g.restart();
  assert.equal(g.enemies.spawn({ position }).id, enemyId);
  assert.equal(g.civilians.spawn({ position }).id, civilianId);
});

const impact = { point: { x: 0, y: 1, z: -3 }, normal: { x: 0, y: 0, z: 1 } };

test('restart clears visible bullet holes', () => {
  const g = makeHeadlessGame({ map: testMap() });
  const { mesh } = createHitMarksView(new Scene(), g.events, config.render.hitMarks);
  g.events.emit('shot-hit', impact);
  assert.equal(mesh.count, 1);
  g.restart();
  assert.equal(mesh.count, 0);
});

test('restart clears guard tracers before the next render', () => {
  const g = makeHeadlessGame({ map: testMap() });
  const scene = new Scene();
  createEnemyView(scene, g);
  g.events.emit('enemy-shot', { origin: { x: 0, y: 1, z: 0 }, end: impact.point });
  assert.equal(scene.children.filter(object => object.isLine).length, 1);
  g.restart();
  assert.equal(scene.children.filter(object => object.isLine).length, 0);
});

test('bullet hole transforms repeat across views for the same impact sequence', () => {
  const matrices = () => {
    const events = createEventBus();
    const { mesh } = createHitMarksView(new Scene(), events, config.render.hitMarks);
    return [impact, impact].map((hit, index) => {
      events.emit('shot-hit', hit);
      const matrix = new Matrix4();
      mesh.getMatrixAt(index, matrix);
      return matrix.elements;
    });
  };
  const first = matrices();
  assert.notDeepEqual(first[0], first[1], 'variation within the same attempt');
  assert.deepEqual(matrices(), first);
});
