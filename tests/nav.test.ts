// Navigation: paths go around walls and through doorways, never through sealed rooms or closed
// doors, and guards actually follow them. Rules only; the grid numbers come from config/nav.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config/index.ts';
import type { BuildingDef, DoorDef, WallDef, XZ } from '../src/types/index.ts';
import { fitsAt } from '../src/world/collision.ts';
import { makeHeadlessGame, createScriptedInput, run, step, testMap } from './helpers/headlessGame.ts';

const dist2d = (a: XZ, b: XZ): number => Math.hypot(a.x - b.x, a.z - b.z);
const pathLength = (from: XZ, path: readonly XZ[]): number => path.reduce((sum, p, i) => sum + dist2d(i ? path[i - 1] : from, p), 0);

interface SetupOptions {
  walls?: WallDef[];
  buildings?: BuildingDef[];
  doors?: DoorDef[];
  tweak?: (cfg: typeof config) => void;
}

function setup({ walls = [], buildings = [], doors = [], tweak }: SetupOptions = {}) {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0.5;   // blind: only hearing and routes matter
  tweak?.(cfg);
  const map = { ...testMap({ walls, buildings }), doors };
  const g = makeHeadlessGame({ config: cfg, input: createScriptedInput(), map });
  return { g, cfg };
}

// Every straight leg of a path must be physically walkable for a guard body.
function assertWalkable(g: ReturnType<typeof makeHeadlessGame>, cfg: typeof config, from: XZ, path: readonly XZ[]): void {
  const body = cfg.enemies.guard.body;
  let prev = from;
  for (const p of path) {
    const n = Math.ceil(dist2d(prev, p) / 0.05);
    for (let k = 0; k <= n; k++) {
      const x = prev.x + ((p.x - prev.x) * k) / n;
      const z = prev.z + ((p.z - prev.z) * k) / n;
      assert.ok(fitsAt(g.world, x, 0.3, z, body.radius, body.height - 0.3), `blocked near (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
    prev = p;
  }
}

const WALL = { x1: -8, z1: -10, x2: 8, z2: -10, height: 3, thickness: 0.3 };

test('a path around a wall exists, is walkable, and is longer than the straight line', () => {
  const { g, cfg } = setup({ walls: [WALL] });
  const from = { x: 0, z: -4 };
  const to = { x: 0, z: -16 };
  const path = g.nav.findPath(from, to, { snap: 0.3 });
  assert.ok(path && path.length >= 2, 'found a path with a corner or two');
  assertWalkable(g, cfg, from, path);
  assert.ok(dist2d(path.at(-1)!, to) < 0.4, 'ends at the target');
  const len = pathLength(from, path);
  assert.ok(len > 12 + 4 && len < 12 + 20, `goes round the wall end, not a huge detour (${len.toFixed(1)} m)`);
});

test('smoothing: open floor is a single straight leg', () => {
  const { g } = setup();
  const path = g.nav.findPath({ x: -10, z: -4 }, { x: 12, z: -20 }, { snap: 0.3 });
  assert.equal(path!.length, 1);
});

const ROOM = { id: 'room', x: 0, z: -12, width: 8, depth: 6, height: 3, wall: 0.2, roof: true };

test('a doorway is a way in; a sealed room is not', () => {
  const door = { at: 0, width: 1.0, height: 2.1 };
  const open = setup({ buildings: [{ ...ROOM, openings: { south: [door] } }] });
  const from = { x: 0, z: 0 };
  const inside = { x: 0, z: -12 };
  const path = open.g.nav.findPath(from, inside, { snap: 0.3 });
  assert.ok(path, 'in through the doorway');
  assertWalkable(open.g, open.cfg, from, path);
  assert.ok(path.some((p) => Math.abs(p.x) < 0.5 && p.z < -8.5 && p.z > -9.5) || pathLength(from, path) < 14, 'passes the doorway');

  const sealed = setup({ buildings: [ROOM] });
  assert.equal(sealed.g.nav.findPath(from, inside, { snap: 0.3 }), null);
});

test('a closed door blocks the way until it is opened', () => {
  const doorway = { at: 0, width: 1.0, height: 2.1 };
  const slab: DoorDef = { id: 'd', x: 0, z: -9.1, width: 1.0, height: 2.1, thickness: 0.2, axis: 'x' };
  const { g } = setup({ buildings: [{ ...ROOM, openings: { south: [doorway] } }], doors: [slab] });
  const from = { x: 0, z: 0 };
  const inside = { x: 0, z: -12 };
  assert.equal(g.nav.findPath(from, inside, { snap: 0.3 }), null, 'door shut');
  g.doors.open(g.doors.byId('d')!);
  assert.ok(g.nav.findPath(from, inside, { snap: 0.3 }), 'door open');
});

test('a sound at a spot behind a wall is "reached" only from the side with a clear line to it', () => {
  const { g } = setup({ walls: [WALL] });
  const path = g.nav.findPath({ x: 0, z: -4 }, { x: 0, z: -10.5 }, { snap: 1 });   // just past the wall
  assert.ok(path, 'goes around to the far side');
  assert.ok(pathLength({ x: 0, z: -4 }, path) > 15, 'not stopping at the near face (no line through the wall)');
});

test('a guard that hears a noise on the far side of a wall walks round and gets there', () => {
  const { g } = setup({ walls: [WALL] });
  const e = g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -4 }, yaw: Math.PI });
  g.events.emit('sound', { position: { x: 0, y: 1, z: -16 }, loudness: 30, type: 'door-kick', source: 'player' });
  for (let i = 0; i < 60 * 25 && e.state !== 'search'; i++) step(g, 1);
  assert.equal(e.state, 'search');
  assert.ok(dist2d(e.position, { x: 0, z: -16 }) <= 1.2, `got there (${dist2d(e.position, { x: 0, z: -16 }).toFixed(1)} m away)`);
});

test('no way there: the guard gives up at once and searches instead of grinding on the wall', () => {
  const { g } = setup({ buildings: [ROOM] });
  const e = g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -2 }, yaw: Math.PI });
  g.events.emit('sound', { position: { x: 0, y: 1, z: -12 }, loudness: 30, type: 'gunshot', source: 'player' });
  run(g, 2);
  assert.equal(e.state, 'search');
});

// --- the real map ---------------------------------------------------------------------------------

test('gray box: a kick at house-a\'s front door brings the back-room guard through the inner door to it', () => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0.5;
  const g = makeHeadlessGame({ config: cfg, input: createScriptedInput() });
  const e = g.enemies.spawn({ archetype: 'guard', position: { x: -4.5, z: 3.5 }, yaw: Math.PI });
  const door = g.doors.byId('house-a-front')!;
  const inner = g.doors.byId('house-a-inner')!;
  const opened: string[] = [];
  g.events.on('door-changed', ({ id, open }) => { if (open) opened.push(id); });
  g.events.emit('sound', { position: { x: door.x, y: 1, z: door.z }, loudness: cfg.audio.loudness['door-kick'], type: 'door-kick', source: 'player' });
  let leftBuilding = false;
  for (let i = 0; i < 60 * 40 && e.state !== 'search'; i++) {
    step(g, 1);
    if (e.position.z < 1.5) leftBuilding = true;
  }
  assert.equal(e.state, 'search', `was ${e.state}`);
  assert.ok(opened.includes('house-a-inner'), 'opened the inner door itself');
  assert.ok(inner.open);
  assert.ok(!leftBuilding, 'took the short way through the building, not round the outside');
  assert.ok(dist2d(e.position, door) <= 1.6, `ended at the door (${dist2d(e.position, door).toFixed(1)} m)`);
});

test('gray box: every dev-mission patrol guard completes a lap of its route', () => {
  const cfg = structuredClone(config);
  cfg.enemies.guard.vision.range = 0.5;
  const mission = cfg.missions['graybox-dev'];
  const g = makeHeadlessGame({ config: cfg, input: createScriptedInput(), mission });
  const patrollers = g.enemies.list.filter((e) => e.route);
  const seen = new Map<string, Set<number>>(patrollers.map((e) => [e.id, new Set<number>()]));
  for (let i = 0; i < 60 * 70; i++) {
    step(g, 1);
    for (const e of patrollers) if (e.patrolWait !== null) seen.get(e.id)!.add(e.routeIndex);
  }
  for (const e of patrollers) assert.equal(seen.get(e.id)!.size, e.route!.length, `${e.id} visited ${[...seen.get(e.id)!]}`);
});
