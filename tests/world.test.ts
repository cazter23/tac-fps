// World building and collision queries: geometry with right answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Box } from '../src/types/index.ts';
import { wallBoxes, buildWorld } from '../src/world/blocks.ts';
import { rayVsBox, raycast, pushOut, fitsAt, supportHeight } from '../src/world/collision.ts';
import { testMap } from './helpers/headlessGame.ts';

const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) < eps;
const unit: Box = { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 }, kind: 'wall' };

test('rayVsBox: hits the near face with the outward normal; misses and inside-starts return null', () => {
  const hit = rayVsBox({ x: 0, y: 1, z: 5 }, { x: 0, y: 0, z: -1 }, unit);
  assert.ok(hit);
  assert.ok(near(hit.t, 4));
  assert.ok(near(hit.tFar, 6));
  assert.deepEqual(hit.normal, { x: 0, y: 0, z: 1 });
  assert.equal(rayVsBox({ x: 3, y: 1, z: 5 }, { x: 0, y: 0, z: -1 }, unit), null);
  assert.equal(rayVsBox({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, unit), null);
  assert.equal(rayVsBox({ x: 0, y: 1, z: 5 }, { x: 0, y: 0, z: -1 }, unit, 3), null, 'beyond maxT');
});

test('wallBoxes: a doorway leaves a gap with a lintel; a window adds a sill', () => {
  const door = wallBoxes({ x1: -5, z1: 0, x2: 5, z2: 0, height: 3, thickness: 0.2, openings: [{ at: 0, width: 1, height: 2.1 }] });
  assert.equal(door.length, 3);   // left, lintel, right
  const lintel = door.find((b) => b.min.y > 0);
  assert.ok(lintel && near(lintel.min.y, 2.1) && near(lintel.min.x, -0.5) && near(lintel.max.x, 0.5));

  const win = wallBoxes({ x1: 0, z1: -5, x2: 0, z2: 5, height: 3, thickness: 0.2, openings: [{ at: 1, width: 1, sill: 0.9, height: 2 }] });
  assert.equal(win.length, 4);    // two sides, sill, lintel
  const sill = win.find((b) => b.min.y === 0 && near(b.max.y, 0.9));
  assert.ok(sill && near(sill.min.z, 0.5) && near(sill.max.z, 1.5));
});

test('raycast finds the nearest box and the ground is a box', () => {
  const world = buildWorld(testMap({ walls: [{ x1: -5, z1: -4, x2: 5, z2: -4, height: 3, thickness: 0.2 }] }));
  const wallHit = raycast(world, { x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100);
  assert.ok(wallHit);
  assert.ok(near(wallHit.t, 3.9));
  assert.equal(wallHit.box.kind, 'wall');
  const groundHit = raycast(world, { x: 0, y: 1.5, z: 0 }, { x: 0, y: -1, z: 0 }, 100);
  assert.ok(groundHit);
  assert.ok(near(groundHit.point.y, 0));
  assert.equal(groundHit.box.kind, 'ground');
});

test('pushOut moves a circle out of a wall; fitsAt and supportHeight read the boxes', () => {
  const world = buildWorld(testMap({ boxes: [{ x: 0, z: 0, width: 2, depth: 2, height: 1 }] }));
  const pos = { x: 1.1, y: 0, z: 0 };
  pushOut(world, pos, 0.3, 0.3, 1.8);
  assert.ok(near(pos.x, 1.3, 1e-9));
  assert.equal(fitsAt(world, 1.1, 0, 0, 0.3, 1.8), false);
  assert.equal(fitsAt(world, 1.1, 1, 0, 0.3, 1.8), true, 'standing on top is free');
  assert.equal(supportHeight(world, 0.5, 0, 0.3, 1.2), 1);
  assert.equal(supportHeight(world, 0.5, 0, 0.3, 0.5), 0, 'crate top too high: the ground supports');
});
