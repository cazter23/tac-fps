// Track 3A audit tests: static XZ spatial index exact equivalence vs brute-force scan,
// mutable unfrozen mock world safety, and worldBuild tuning propagation in blocks.ts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.ts';
import { worldBuild } from '../src/config/worldBuild.ts';
import type { Box, EventBus, MapData, MapGraph, RayHit, Vec3, WorldData } from '../src/types/index.ts';
import { buildWorld, buildingBoxes, floorAt } from '../src/world/blocks.ts';
import { fitsAt, pushOut, raycast, supportHeight, type CollisionWorld } from '../src/world/collision.ts';
import { createDoors } from '../src/world/door.ts';
import { testMap } from './helpers/headlessGame.ts';

// Deterministic PRNG (mulberry32).
function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function range(rng: () => number, lo: number, hi: number): number {
  return lo + (hi - lo) * rng();
}

function normalize(x: number, y: number, z: number): Vec3 {
  const len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
}

function attachActiveDoors(world: WorldData) {
  const events: EventBus = {
    clear() {},
    on() { return () => {}; },
    onAny() { return () => {}; },
    off() {},
    emit() {},
  };
  const doors = createDoors({
    world,
    events,
    audio: config.audio,
    stats: config.feel,
    tuning: config.feel.doors,
  });
  // Swing roughly half the doors partway or fully open so dynamicBoxes contains multi-segment leaves.
  doors.list.forEach((door, idx) => {
    if (idx % 2 === 0) {
      doors.open(door, { from: { x: door.x + door.normal.x, z: door.z + door.normal.z } });
    }
  });
  for (let i = 0; i < 15; i++) doors.update(null, 0.05);
  return doors;
}

function worldBounds(boxes: readonly Box[]) {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const b of boxes) {
    if (b.min.x < minX) minX = b.min.x;
    if (b.min.y < minY) minY = b.min.y;
    if (b.min.z < minZ) minZ = b.min.z;
    if (b.max.x > maxX) maxX = b.max.x;
    if (b.max.y > maxY) maxY = b.max.y;
    if (b.max.z > maxZ) maxZ = b.max.z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

function assertHitsEqual(actual: RayHit | null, expected: RayHit | null, label: string): void {
  if (expected === null) {
    assert.equal(actual, null, `${label}: expected null hit`);
    return;
  }
  assert.notEqual(actual, null, `${label}: expected non-null hit`);
  assert.ok(actual !== null);
  assert.equal(actual.box, expected.box, `${label}: hit box mismatch`);
  assert.equal(actual.t, expected.t, `${label}: hit t mismatch`);
  assert.equal(actual.tFar, expected.tFar, `${label}: hit tFar mismatch`);
  assert.deepEqual(actual.normal, expected.normal, `${label}: hit normal mismatch`);
  assert.deepEqual(actual.point, expected.point, `${label}: hit point mismatch`);
}

function verifyMapEquivalence(mapName: string, map: MapData | MapGraph, seed: number): void {
  const rng = makeRng(seed);
  const world = buildWorld(map);
  assert.equal(Object.isFrozen(world.staticBoxes), true, `${mapName}: staticBoxes should be frozen`);
  const doors = attachActiveDoors(world);
  assert.ok(world.dynamicBoxes.length > 0, `${mapName}: expected dynamic door boxes`);

  // Brute-force mirror (no staticBoxes/dynamicBoxes properties -> forces linear scan).
  const brute: CollisionWorld = { boxes: [...world.staticBoxes, ...world.dynamicBoxes] };
  const bounds = worldBounds(brute.boxes);
  const cellSize = worldBuild.spatialCellSize;

  // --- 1. Raycast equivalence (240+ rays) ---
  const rays: { label: string; origin: Vec3; dir: Vec3; maxDist: number }[] = [];

  // 1a. 140 general 3D rays (horizontal, angled, steep) inside bounds with varied maxDist.
  for (let i = 0; i < 140; i++) {
    const origin = {
      x: range(rng, bounds.minX - 2, bounds.maxX + 2),
      y: range(rng, bounds.minY - 1, bounds.maxY + 2),
      z: range(rng, bounds.minZ - 2, bounds.maxZ + 2),
    };
    const mode = i % 4;
    let dir: Vec3;
    if (mode === 0) {
      const a = range(rng, 0, Math.PI * 2);
      dir = { x: Math.cos(a), y: 0, z: Math.sin(a) };
    } else if (mode === 1) {
      dir = normalize(range(rng, -1, 1), range(rng, -1, 1), range(rng, -1, 1));
    } else if (mode === 2) {
      dir = normalize(range(rng, -0.05, 0.05), rng() < 0.5 ? -1 : 1, range(rng, -0.05, 0.05));
    } else {
      const axis = i % 3;
      const sign = rng() < 0.5 ? -1 : 1;
      dir = axis === 0 ? { x: sign, y: 0, z: 0 } : axis === 1 ? { x: 0, y: sign, z: 0 } : { x: 0, y: 0, z: sign };
    }
    const maxDist = i % 5 === 0 ? range(rng, 0.2, 8) : i % 5 === 1 ? range(rng, 8, 30) : Infinity;
    rays.push({ label: `${mapName}:general#${i}`, origin, dir, maxDist });
  }

  // 1b. 30 rays starting strictly outside world bounds pointing inward or missing.
  for (let i = 0; i < 30; i++) {
    const angle = (i / 30) * Math.PI * 2;
    const dist = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) + 15;
    const origin = {
      x: Math.cos(angle) * dist,
      y: range(rng, bounds.minY - 3, bounds.maxY + 4),
      z: Math.sin(angle) * dist,
    };
    const target = {
      x: range(rng, bounds.minX - 5, bounds.maxX + 5),
      y: range(rng, bounds.minY, bounds.maxY),
      z: range(rng, bounds.minZ - 5, bounds.maxZ + 5),
    };
    const dir = normalize(target.x - origin.x, target.y - origin.y, target.z - origin.z);
    rays.push({ label: `${mapName}:outside#${i}`, origin, dir, maxDist: i % 3 === 0 ? 25 : Infinity });
  }

  // 1c. 25 rays starting inside boxes (must skip containing box and hit next box, matching rayVsBox).
  for (let i = 0; i < 25; i++) {
    const b = world.staticBoxes[Math.floor(rng() * world.staticBoxes.length)];
    const origin = {
      x: (b.min.x + b.max.x) / 2,
      y: (b.min.y + b.max.y) / 2,
      z: (b.min.z + b.max.z) / 2,
    };
    const dir = normalize(range(rng, -1, 1), range(rng, -0.5, 0.5), range(rng, -1, 1));
    rays.push({ label: `${mapName}:inside#${i}`, origin, dir, maxDist: Infinity });
  }

  // 1d. 25 grazing rays along walls, cell boundaries, and grid corners.
  for (let i = 0; i < 25; i++) {
    const b = world.staticBoxes[Math.floor(rng() * world.staticBoxes.length)];
    if (i % 3 === 0) {
      // Exact wall face graze.
      rays.push({
        label: `${mapName}:graze-wall#${i}`,
        origin: { x: b.min.x, y: (b.min.y + b.max.y) / 2, z: b.min.z - 5 },
        dir: { x: 0, y: 0, z: 1 },
        maxDist: 50,
      });
    } else if (i % 3 === 1) {
      // Diagonal ray through exact cell grid corners.
      const k = Math.floor(range(rng, -4, 4));
      rays.push({
        label: `${mapName}:grid-corner#${i}`,
        origin: { x: bounds.minX + k * cellSize, y: range(rng, -2.5, 2.5), z: bounds.minZ + k * cellSize },
        dir: normalize(1, 0, 1),
        maxDist: Infinity,
      });
    } else {
      // Exact vertical up and down at random wall edge.
      rays.push({
        label: `${mapName}:vertical#${i}`,
        origin: { x: b.max.x, y: range(rng, bounds.minY - 1, bounds.maxY + 2), z: b.min.z },
        dir: { x: 0, y: i % 2 === 0 ? -1 : 1, z: 0 },
        maxDist: Infinity,
      });
    }
  }

  // 1e. Rays aimed directly at dynamic door leaves (both open and closed).
  for (const door of doors.list) {
    const leafBox = door.boxes[Math.floor(door.boxes.length / 2)];
    const target = {
      x: (leafBox.min.x + leafBox.max.x) / 2,
      y: (leafBox.min.y + leafBox.max.y) / 2,
      z: (leafBox.min.z + leafBox.max.z) / 2,
    };
    const origin = { x: target.x + door.normal.x * 2.5, y: target.y, z: target.z + door.normal.z * 2.5 };
    const dir = normalize(target.x - origin.x, target.y - origin.y, target.z - origin.z);
    rays.push({ label: `${mapName}:door#${door.id}`, origin, dir, maxDist: 10 });
  }

  // 1f. Degenerate maxDist = 0 and tiny maxDist.
  rays.push({ label: `${mapName}:zero-dist`, origin: { x: 0, y: 1, z: 0 }, dir: { x: 1, y: 0, z: 0 }, maxDist: 0 });

  assert.ok(rays.length >= 220, `${mapName}: expected 220+ rays, got ${rays.length}`);
  for (const r of rays) {
    assertHitsEqual(
      raycast(world, r.origin, r.dir, r.maxDist),
      raycast(brute, r.origin, r.dir, r.maxDist),
      r.label,
    );
  }

  // --- 2. supportHeight equivalence (120+ queries) ---
  const floorYs = [...world.floors.map((f) => f.y), ...world.stairs.flatMap((s) => [(s.lowerY + s.upperY) / 2, s.upperY])];
  for (let i = 0; i < 120; i++) {
    const x = i < 105
      ? range(rng, bounds.minX - 1, bounds.maxX + 1)
      : range(rng, bounds.maxX + 5, bounds.maxX + 20);
    const z = range(rng, bounds.minZ - 1, bounds.maxZ + 1);
    const r = [0.05, 0.35, 0.75][i % 3];
    const baseFloor = floorYs[i % floorYs.length];
    const maxY = baseFloor + range(rng, -0.5, 4.0);
    const actual = supportHeight(world, x, z, r, maxY);
    const expected = supportHeight(brute, x, z, r, maxY);
    assert.equal(actual, expected, `${mapName}:supportHeight#${i} at (${x}, ${z}, r=${r}, maxY=${maxY})`);
  }
  // Explicitly probe every stair step if the map has stairs.
  for (const stair of world.stairs) {
    for (let s = 0; s <= stair.steps; s++) {
      const frac = s / stair.steps;
      const x = stair.lower.x + (stair.upper.x - stair.lower.x) * frac;
      const z = stair.lower.z + (stair.upper.z - stair.lower.z) * frac;
      const maxY = stair.lowerY + (stair.upperY - stair.lowerY) * frac + 0.35;
      assert.equal(
        supportHeight(world, x, z, 0.35, maxY),
        supportHeight(brute, x, z, 0.35, maxY),
        `${mapName}:stair-support:${stair.id}#${s}`,
      );
    }
  }

  // --- 3. fitsAt equivalence (120+ queries) ---
  for (let i = 0; i < 120; i++) {
    const x = range(rng, bounds.minX - 3, bounds.maxX + 3);
    const z = range(rng, bounds.minZ - 3, bounds.maxZ + 3);
    const y = floorYs[i % floorYs.length] + (i % 4 === 0 ? range(rng, -0.4, 2.5) : 0);
    const r = [0.25, 0.35, 0.6][i % 3];
    const h = i % 2 === 0 ? 1.8 : 1.1;
    assert.equal(
      fitsAt(world, x, y, z, r, h),
      fitsAt(brute, x, y, z, r, h),
      `${mapName}:fitsAt#${i} at (${x}, ${y}, ${z})`,
    );
  }

  // --- 4. pushOut equivalence (65+ overlapping / corner / door / stair cases) ---
  const pushCases: { label: string; pos: { x: number; z: number }; r: number; yMin: number; yMax: number; passes: number }[] = [];

  // 4a. Overlapping wall & prop faces and corners (including centers deep inside boxes).
  const solidBoxes = world.staticBoxes.filter((b) => b.kind !== 'ground' && b.kind !== 'floor' && b.kind !== 'roof');
  for (let i = 0; i < 55; i++) {
    const b = solidBoxes[Math.floor(rng() * solidBoxes.length)];
    const kind = i % 3;
    const x = kind === 0 ? b.min.x + range(rng, -0.3, 0.3) : kind === 1 ? b.max.x + range(rng, -0.3, 0.3) : (b.min.x + b.max.x) / 2;
    const z = kind === 0 ? b.min.z + range(rng, -0.3, 0.3) : kind === 1 ? b.max.z + range(rng, -0.3, 0.3) : (b.min.z + b.max.z) / 2;
    const yMin = b.min.y + 0.1;
    const yMax = b.min.y + 1.8;
    const r = [0.3, 0.45, 0.7][i % 3];
    const passes = [1, 3, 5][i % 3];
    pushCases.push({ label: `${mapName}:solid-push#${i}`, pos: { x, z }, r, yMin, yMax, passes });
  }

  // 4b. Near dynamic door leaves (both closed and swung).
  for (const door of doors.list) {
    const leaf = door.boxes[0];
    pushCases.push({
      label: `${mapName}:door-push#${door.id}`,
      pos: { x: (leaf.min.x + leaf.max.x) / 2 + 0.1, z: (leaf.min.z + leaf.max.z) / 2 + 0.1 },
      r: 0.35,
      yMin: door.y + 0.2,
      yMax: door.y + 1.8,
      passes: 3,
    });
  }

  // 4c. On stairs and near stair railings.
  for (const stair of world.stairs) {
    for (let s = 0; s < 5; s++) {
      const frac = s / 4;
      pushCases.push({
        label: `${mapName}:stair-push:${stair.id}#${s}`,
        pos: {
          x: stair.lower.x + (stair.upper.x - stair.lower.x) * frac + range(rng, -0.4, 0.4),
          z: stair.lower.z + (stair.upper.z - stair.lower.z) * frac + range(rng, -0.4, 0.4),
        },
        r: 0.35,
        yMin: stair.lowerY + (stair.upperY - stair.lowerY) * frac + 0.25,
        yMax: stair.lowerY + (stair.upperY - stair.lowerY) * frac + 1.8,
        passes: 3,
      });
    }
  }

  assert.ok(pushCases.length >= 50, `${mapName}: expected 50+ pushOut cases, got ${pushCases.length}`);
  for (const c of pushCases) {
    const posSpatial = { ...c.pos };
    const posBrute = { ...c.pos };
    const movedSpatial = pushOut(world, posSpatial, c.r, c.yMin, c.yMax, c.passes);
    const movedBrute = pushOut(brute, posBrute, c.r, c.yMin, c.yMax, c.passes);
    assert.equal(movedSpatial, movedBrute, `${c.label}: moved flag mismatch`);
    assert.equal(posSpatial.x, posBrute.x, `${c.label}: x mismatch`);
    assert.equal(posSpatial.z, posBrute.z, `${c.label}: z mismatch`);
  }
}

test('spatial index matches brute-force collision on graybox', () => {
  verifyMapEquivalence('graybox', config.maps.graybox, 0x3a000001);
});

test('spatial index matches brute-force collision on nightingale', () => {
  verifyMapEquivalence('nightingale', config.maps.nightingale, 0x3a000002);
});

test('unfrozen mock worlds bypass static spatial cache and reflect mutations immediately', () => {
  const staticBoxes: Box[] = [
    { min: { x: -20, y: -1, z: -20 }, max: { x: 20, y: 0, z: 20 }, kind: 'ground' },
  ];
  const dynamicBoxes: Box[] = [];
  const mockWorld: CollisionWorld = {
    staticBoxes,
    dynamicBoxes,
    get boxes() { return [...staticBoxes, ...dynamicBoxes]; },
  };

  assert.equal(Object.isFrozen(mockWorld.staticBoxes), false);
  assert.equal(raycast(mockWorld, { x: 0, y: 1, z: 5 }, { x: 0, y: 0, z: -1 }, 20), null);
  assert.equal(fitsAt(mockWorld, 0, 0, 0, 0.35, 1.8), true);
  assert.equal(supportHeight(mockWorld, 0, 0, 0.35, 2), 0);

  // Mutate unfrozen staticBoxes by adding a wall at z = 0.
  const addedWall: Box = { min: { x: -2, y: 0, z: -0.5 }, max: { x: 2, y: 2.5, z: 0.5 }, kind: 'wall' };
  staticBoxes.push(addedWall);

  const hit = raycast(mockWorld, { x: 0, y: 1, z: 5 }, { x: 0, y: 0, z: -1 }, 20);
  assert.notEqual(hit, null);
  assert.ok(hit !== null);
  assert.equal(hit.box, addedWall);
  assert.ok(Math.abs(hit.t - 4.5) < 1e-9);
  assert.equal(fitsAt(mockWorld, 0, 0, 0, 0.35, 1.8), false);
  assert.equal(supportHeight(mockWorld, 0, 0, 0.35, 3), 2.5);

  // Remove the box again and confirm queries immediately revert.
  staticBoxes.pop();
  assert.equal(raycast(mockWorld, { x: 0, y: 1, z: 5 }, { x: 0, y: 0, z: -1 }, 20), null);
  assert.equal(fitsAt(mockWorld, 0, 0, 0, 0.35, 1.8), true);
});

test('frozen empty staticBoxes with dynamicBoxes still works cleanly', () => {
  const dynBox: Box = { min: { x: -1, y: 0, z: -1 }, max: { x: 1, y: 2, z: 1 }, kind: 'door' };
  const emptyStaticBoxes = Object.freeze([] as Box[]) as unknown as Box[];
  const emptyStaticWorld: CollisionWorld = {
    staticBoxes: emptyStaticBoxes,
    dynamicBoxes: [dynBox],
    get boxes() { return [...emptyStaticBoxes, dynBox]; },
  };
  const hit = raycast(emptyStaticWorld, { x: 0, y: 1, z: 4 }, { x: 0, y: 0, z: -1 }, 10);
  assert.notEqual(hit, null);
  assert.ok(hit !== null);
  assert.equal(hit.box, dynBox);
  assert.equal(fitsAt(emptyStaticWorld, 0, 0, 0, 0.35, 1.8), false);
});

test('blocks.ts respects worldBuild tuning for groundThickness, roofThickness, and floorAtSlack', () => {
  const legacyMap = testMap({
    buildings: [
      { id: 'shed', x: 0, z: 0, width: 6, depth: 6, height: 3, wall: 0.2, roof: true },
    ],
  });
  const customTuning = { ...worldBuild, groundThickness: 2.5, roofThickness: 0.45 };
  const world = buildWorld(legacyMap, customTuning);

  const ground = world.staticBoxes.find((b) => b.kind === 'ground');
  assert.ok(ground, 'expected ground box');
  assert.equal(ground.min.y, -2.5);
  assert.equal(ground.max.y, 0);

  const roof = world.staticBoxes.find((b) => b.kind === 'roof');
  assert.ok(roof, 'expected roof box');
  assert.equal(roof.min.y, 3);
  assert.ok(Math.abs((roof.max.y - roof.min.y) - 0.45) < 1e-9);

  // Direct buildingBoxes call also honours custom tuning.
  assert.ok(legacyMap.buildings);
  const directRoof = buildingBoxes(legacyMap.buildings[0], customTuning).find((b) => b.kind === 'roof');
  assert.ok(directRoof);
  assert.ok(Math.abs((directRoof.max.y - directRoof.min.y) - 0.45) < 1e-9);

  // floorAt default slack uses worldBuild.floorAtSlack (0.3).
  const multiFloor = { floors: [{ floor: -1, y: -3.2 }, { floor: 0, y: 0 }] };
  assert.equal(floorAt(multiFloor, -(worldBuild.floorAtSlack - 0.05)), 0);
  assert.equal(floorAt(multiFloor, -(worldBuild.floorAtSlack + 0.05)), -1);
});
