// Player movement rules: walls stop you, doorways let you through, vault/crouch/lean
// respect the geometry. These are outcomes, not feel — speeds and timings aren't tested.
import { test } from 'node:test';
import type { Opening, WallDef } from '../src/types/index.ts';
import { fitsAt } from '../src/world/collision.ts';
import assert from 'node:assert/strict';
import { makeHeadlessGame, createScriptedInput, run, testMap, type TestMapOptions } from './helpers/headlessGame.ts';

const wallAcross = (z: number, openings: Opening[] = []): WallDef => ({ x1: -10, z1: z, x2: 10, z2: z, height: 3, thickness: 0.2, openings });

function setup(mapParts: TestMapOptions) {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ input, map: testMap(mapParts) });
  return { g, input, p: g.player, r: g.player.stats.body.radius };
}

test('walking into a wall stops at its face', () => {
  const { g, input, p, r } = setup({ walls: [wallAcross(-3)] });
  input.hold('move-forward');
  run(g, 4);
  assert.ok(Math.abs(p.pos.z - (-3 + 0.1 + r)) < 1e-6, `stopped at ${p.pos.z}`);
});

test('a doorway lets you through', () => {
  const { g, input, p } = setup({ walls: [wallAcross(-3, [{ at: 0, width: 1, height: 2.1 }])] });
  input.hold('move-forward');
  run(g, 4);
  assert.ok(p.pos.z < -4, `got through to ${p.pos.z}`);
});

test('vault over a low wall lands on the far side', () => {
  const { g, input, p } = setup({ walls: [{ x1: -3, z1: -1, x2: 3, z2: -1, height: 0.9, thickness: 0.3 }] });
  input.tap('vault');
  run(g, 1);
  assert.equal(p.vault, null);
  assert.ok(p.pos.z < -1.15 - p.stats.body.radius + 1e-6, `landed at ${p.pos.z}`);
  assert.equal(p.pos.y, 0);
});

test('vault onto a deep crate ends on top of it; a tall box cannot be vaulted', () => {
  const crate = setup({ boxes: [{ x: 0, z: -1.5, width: 2, depth: 2, height: 1 }] });
  crate.input.tap('vault');
  run(crate.g, 1);
  assert.equal(crate.p.pos.y, 1);

  const tall = setup({ boxes: [{ x: 0, z: -1.5, width: 2, depth: 2, height: 1.6 }] });
  tall.input.tap('vault');
  run(tall.g, 1);
  assert.equal(tall.p.pos.y, 0);
  assert.equal(tall.p.vault, null);
});

test('a window too low to stand through is vaulted crouched', () => {
  // Sill at 0.9, top at 2.2: 1.3 m of opening — standing (1.8) won't fit, crouched (1.15) will.
  const { g, input, p } = setup({ walls: [wallAcross(-0.6, [{ at: 0, width: 1.2, sill: 0.9, height: 2.2 }])] });
  input.tap('vault');
  run(g, 0.05);
  assert.ok(p.vault && p.vault.crouch, 'vaulting crouched');
  run(g, 1);
  assert.ok(p.pos.z < -0.7 - p.stats.body.radius, `through to ${p.pos.z}`);
  assert.equal(p.crouched, false, 'stands back up where there is room');
});

test('you cannot stand up under a low ceiling', () => {
  const { g, input, p } = setup({ boxes: [{ x: 0, z: 0, y: 1.4, width: 4, depth: 4, height: 0.3 }] });
  input.tap('crouch');
  run(g, 0.2);
  assert.equal(p.crouched, true);
  input.tap('crouch');        // try to stand
  run(g, 0.2);
  assert.equal(p.crouched, true, 'still crouched: no headroom');
});

test('leaning into an adjacent wall keeps the eye off it', () => {
  // Wall running along z just to the right (+x) of the player.
  const { g, input, p } = setup({ walls: [{ x1: 0.5, z1: -5, x2: 0.5, z2: 5, height: 3, thickness: 0.2 }] });
  input.hold('lean-right');
  run(g, 1);
  const wallFace = 0.4;
  assert.ok(p.leanReach > 0 && p.leanReach < p.stats.lean.offset, `reach ${p.leanReach}`);
  assert.ok(p.pos.x + p.leanReach <= wallFace - p.stats.lean.wallMargin + 1e-6);
});

test('the graybox east-window vault clears the sill and lintel on every tick', () => {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ input });
  const p = g.player;
  p.respawn({ x: -2.5, z: 8, yaw: Math.PI / 2 });
  input.tap('vault');
  g.update();
  assert.ok(p.vault?.crouch);
  for (let i = 0; i < Math.ceil(p.stats.vault.duration / g.dt) + 1; i++) {
    g.update();
    assert.ok(fitsAt(g.world, p.pos.x, p.pos.y, p.pos.z, p.stats.body.radius, p.height()));
  }
  assert.equal(p.vault, null);
  assert.ok(p.pos.x < -3.5);
});
