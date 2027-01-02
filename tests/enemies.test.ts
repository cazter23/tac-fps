// Enemy perception and combat rules: vision cone, line of sight (with a fake raycast),
// reaction delay, aim error, and shots in both directions. Not feel: the numbers come from
// config/enemies.ts; these tests check the rules, not whether they play well.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config/index.ts';
import { castCylinderTargets } from '../src/weapons/hitscan.ts';
import { rayVsCylinder } from '../src/world/collision.ts';
import {
  angleDiff,
  yawTo,
  inCone,
  hasLineOfSight,
  perceiveTarget,
  createReactionTimer,
  type RaycastFn,
} from '../src/enemies/ai/perception.ts';
import { applyAimError, dirBetween } from '../src/enemies/ai/aim.ts';
import { createRng } from '../src/core/math.ts';
import type { EventMap, GuardArchetypeDef, Vec3, VisionCone, WallDef, XZ } from '../src/types/index.ts';
import { makeHeadlessGame, createScriptedInput, run, step, testMap } from './helpers/headlessGame.ts';

const P = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const vision: VisionCone = { fovDegrees: 90, range: 20 };

// --- cone -----------------------------------------------------------------------------

test('yawTo agrees with the yaw convention: 0 faces −Z, positive turns left (−X)', () => {
  assert.ok(Math.abs(yawTo(P(0, 0, 0), P(0, 0, -5))) < 1e-9);
  assert.ok(Math.abs(yawTo(P(0, 0, 0), P(-5, 0, 0)) - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(Math.abs(yawTo(P(0, 0, 0), P(0, 0, 5))) - Math.PI) < 1e-9);
  assert.ok(Math.abs(angleDiff(3.0, -3.0)) < 0.3, 'shortest way round the wrap');
});

test('cone: in front is seen; behind, outside the half-angle and beyond range are not', () => {
  const eye = P(0, 1.6, 0);
  assert.ok(inCone(eye, 0, P(0, 1.6, -10), vision));
  assert.ok(inCone(eye, 0, P(0, 1.6, -20), vision), 'exactly at range counts');
  assert.ok(!inCone(eye, 0, P(0, 1.6, -21), vision), 'past range');
  assert.ok(!inCone(eye, 0, P(0, 1.6, 10), vision), 'behind');
  const at = (deg: number): Vec3 => P(-Math.sin((deg * Math.PI) / 180) * 10, 1.6, -Math.cos((deg * Math.PI) / 180) * 10);
  assert.ok(inCone(eye, 0, at(44), vision), 'inside the half angle (45°)');
  assert.ok(!inCone(eye, 0, at(46), vision), 'outside the half angle');
  assert.ok(inCone(eye, Math.PI / 2, P(-10, 1.6, 0), vision), 'cone follows the facing');
});

// --- line of sight with a fake raycast ----------------------------------------------------

test('line of sight: clear, blocked by something nearer, and a blocker beyond the target', () => {
  const from = P(0, 1.6, 0);
  const to = P(0, 1.6, -10);
  assert.ok(hasLineOfSight(() => null, from, to));
  assert.ok(!hasLineOfSight(() => ({ t: 4 }), from, to));
  assert.ok(hasLineOfSight(() => ({ t: 12 }), from, to), 'a wall behind the player does not block');
  let seen: { o: Vec3; d: Vec3; max: number } | undefined;
  hasLineOfSight((o, d, max) => { seen = { o, d, max }; return null; }, from, to);
  assert.equal(seen!.max, 10);
  assert.ok(Math.abs(seen!.d.z + 1) < 1e-9 && Math.abs(seen!.d.x) < 1e-9, 'ray points at the target');
});

test('perceiveTarget: any visible point counts, so an exposed head is enough', () => {
  const eye = P(0, 1.6, 0);
  const head = P(0, 1.6, -10);
  const torso = P(0, 1.0, -10);
  // A low wall hides the torso but not the head.
  const raycast: RaycastFn = (_o, d) => (d.y < -0.01 ? { t: 3 } : null);
  const got = perceiveTarget({ raycast, eye, yaw: 0, vision, points: [head, torso] });
  assert.deepEqual(got!.point, head);
  assert.equal(perceiveTarget({ raycast: () => ({ t: 3 }), eye, yaw: 0, vision, points: [head, torso] }), null);
  assert.equal(perceiveTarget({ raycast: () => null, eye, yaw: Math.PI, vision, points: [head, torso] }), null, 'facing away');
});

// --- reaction delay ---------------------------------------------------------------------------

test('reaction timer: ready only after continuous sight for the delay; forgets after a gap', () => {
  const t = createReactionTimer(0.4, 0.5);
  assert.equal(t.update(false, 0.1), false, 'never seen is never ready');
  let ready = false;
  for (let i = 0; i < 20; i++) ready = t.update(true, 0.016);
  assert.equal(ready, false, '0.32 s is not enough');
  assert.equal(t.update(true, 0.1), true, 'now past 0.4 s');

  const u = createReactionTimer(0.4, 0.5);
  u.update(true, 0.3);
  u.update(false, 0.2);                       // short gap: progress kept
  assert.equal(u.update(true, 0.15), true);
  const v = createReactionTimer(0.4, 0.5);
  v.update(true, 0.3);
  v.update(false, 0.6);                       // long gap: starts over
  assert.equal(v.update(true, 0.15), false);
});

// --- aim error ---------------------------------------------------------------------------------

test('aim error never exceeds the cone, spreads out, and zero error is exact', () => {
  const rng = createRng(7);
  const dir = dirBetween(P(0, 1.6, 0), P(3, 1.0, -12));
  const max = 0.03;
  let farthest = 0;
  let sumX = 0;
  for (let i = 0; i < 2000; i++) {
    const d = applyAimError(dir, max, rng);
    const dot = d.x * dir.x + d.y * dir.y + d.z * dir.z;
    const angle = Math.acos(Math.min(1, dot));
    assert.ok(angle <= max + 1e-9, `shot strayed ${angle}`);
    assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9, 'still a unit vector');
    farthest = Math.max(farthest, angle);
    sumX += d.x - dir.x;
  }
  assert.ok(farthest > max * 0.9, 'error actually uses the cone');
  assert.ok(Math.abs(sumX / 2000) < max * 0.2, 'no systematic drift');
  assert.deepEqual(applyAimError(dir, 0, rng), dir);
});

// --- ray vs cylinder -------------------------------------------------------------------------------

test('rayVsCylinder: side, top cap, miss, behind, range, and starting inside', () => {
  const fwd = { x: 0, y: 0, z: -1 };
  const hit = rayVsCylinder(P(0, 1, 5), fwd, 0, 0, 0.3, 0, 1.8)!;
  assert.ok(Math.abs(hit.t - 4.7) < 1e-9);
  assert.ok(Math.abs(hit.normal.z - 1) < 1e-9);
  assert.equal(rayVsCylinder(P(1, 1, 5), fwd, 0, 0, 0.3, 0, 1.8), null, 'passes beside it');
  assert.equal(rayVsCylinder(P(0, 2.5, 5), fwd, 0, 0, 0.3, 0, 1.8), null, 'passes over it');
  assert.equal(rayVsCylinder(P(0, 1, -5), fwd, 0, 0, 0.3, 0, 1.8), null, 'cylinder is behind the ray');
  assert.equal(rayVsCylinder(P(0, 1, 5), fwd, 0, 0, 0.3, 0, 1.8, 4), null, 'out of range');
  assert.equal(rayVsCylinder(P(0, 1, 0), fwd, 0, 0, 0.3, 0, 1.8), null, 'starts inside');
  const down = rayVsCylinder(P(0.1, 5, 0), { x: 0, y: -1, z: 0 }, 0, 0, 0.3, 0, 1.8)!;
  assert.ok(Math.abs(down.t - 3.2) < 1e-9 && down.normal.y === 1, 'lands on the top cap');
});

// --- the whole thing, headless --------------------------------------------------------------------------

interface ArenaOptions {
  walls?: WallDef[];
  guardYaw?: number;
  guard?: XZ & { y?: number };
  tweak?: (def: GuardArchetypeDef) => void;
  god?: boolean;
}

// Player at the origin facing −Z; the guard 10 m north, facing the player (south = yaw π).
// The player is in god mode by default so these tests can watch the guard keep firing; the
// lethality rules (two hits and you are down) are in lethality.test.ts.
function arena({ walls = [], guardYaw = Math.PI, guard = { x: 0, z: -10 }, tweak, god = true }: ArenaOptions = {}) {
  const cfg = structuredClone(config);
  tweak?.(cfg.enemies.guard);
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, input, map: testMap({ walls }) });
  g.health.god = god;
  const e = g.enemies.spawn({ archetype: 'guard', position: guard, yaw: guardYaw });
  const shots: Array<EventMap['enemy-shot'] & { time: number }> = [];
  g.events.on('enemy-shot', (s) => shots.push({ ...s, time: g.time }));
  return { g, input, e, shots, cfg };
}

test('an enemy that sees you waits the reaction delay, then fires at the configured rate', () => {
  const { g, e, shots, cfg } = arena();
  const def = cfg.enemies.guard;
  run(g, def.reactionSeconds * 0.9);
  assert.equal(shots.length, 0, 'still reacting');
  assert.equal(e.state, 'idle', 'not committed yet');
  run(g, 0.3);
  assert.ok(shots.length >= 1, 'opened fire');
  assert.equal(e.state, 'engage');
  assert.ok(shots[0].time >= def.reactionSeconds - 0.02, 'not before the delay');
  const first = shots.length;
  run(g, 1);
  const rate = (shots.length - first) / 1;
  assert.ok(Math.abs(rate - def.fire.rpm / 60) <= 1, `~${def.fire.rpm / 60} shots/s, got ${rate}`);
});

test('walls block sight: no spotting, no shots; a window-sized gap lets it through', () => {
  const wall: WallDef = { x1: -5, z1: -5, x2: 5, z2: -5, height: 3, thickness: 0.3 };
  const hidden = arena({ walls: [wall] });
  run(hidden.g, 3);
  assert.equal(hidden.shots.length, 0);
  assert.equal(hidden.e.state, 'idle');
  const open = arena({ walls: [{ ...wall, openings: [{ at: 0, width: 2, height: 3 }] }] });
  run(open.g, 3);
  assert.ok(open.shots.length > 0);
});

test('the vision cone matters: an enemy facing away does not see you', () => {
  const { g, e, shots } = arena({ guardYaw: 0 });   // faces north, player is south of it
  run(g, 3);
  assert.equal(shots.length, 0);
  assert.equal(e.state, 'idle');
});

test('beyond vision range nobody is seen', () => {
  const { g, shots } = arena({ guard: { x: 0, z: -40 } });
  run(g, 3);
  assert.equal(shots.length, 0);
});

test('with zero aim error every shot at a standing player hits; a wide error mostly misses far away', () => {
  const exact = arena({ tweak: (d) => { d.fire.aimError = 0; } });
  const hits: EventMap['player-hit'][] = [];
  exact.g.events.on('player-hit', (h) => hits.push(h));
  run(exact.g, 2);
  assert.ok(exact.shots.length >= 4);
  assert.equal(hits.length, exact.shots.length);
  assert.equal(hits[0].damage, exact.cfg.enemies.guard.fire.damage);

  const wild = arena({ guard: { x: 0, z: -30 }, tweak: (d) => { d.fire.aimError = 0.2; } });
  run(wild.g, 4);
  assert.ok(wild.shots.length >= 8);
  const landed = wild.shots.filter((s) => s.hitPlayer).length;
  assert.ok(landed < wild.shots.length / 2, `${landed}/${wild.shots.length} landed`);
});

test('enemy bullets that miss the player hit the wall behind and leave a mark event', () => {
  const back: WallDef = { x1: -10, z1: 6, x2: 10, z2: 6, height: 3, thickness: 0.2 };
  const { g, e } = arena({ walls: [back], tweak: (d) => { d.fire.aimError = 0.3; } });
  const marks: EventMap['shot-hit'][] = [];
  g.events.on('shot-hit', (h) => marks.push(h));
  run(g, 3);
  assert.ok(marks.length > 0);
  const mark = marks[0];
  assert.equal(mark.kind, 'wall');
  assert.equal('enemyId' in mark ? mark.enemyId : undefined, e.id);
  assert.ok(!Object.hasOwn(mark, 'weaponId'));
});

test('player bullets: rifle kills a guard in one hit, pistol takes two, walls stop them', () => {
  const kill = (weaponId: string, shots: number) => {
    const cfg = { ...structuredClone(config), defaultWeaponId: weaponId };
    const input = createScriptedInput();
    const g = makeHeadlessGame({ config: cfg, input, map: testMap() });
    const e = g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -10 }, yaw: 0 });   // back turned: stays unaware
    const died: string[] = [];
    g.events.on('enemy-died', (d) => died.push(d.enemy.id));
    for (let i = 0; i < shots; i++) {
      // Aim the eye at the torso. Eye height is what the camera gives us; pitch to suit.
      const eye = g.aim().origin;
      const dy = e.position.y + 1.2 - eye.y;
      g.player.pitch = Math.atan2(dy, 10);
      input.tap('fire');
      run(g, 0.5);
    }
    return { e, died };
  };
  const rifle = kill('rifle-basic', 1);
  assert.equal(rifle.e.alive, false);
  assert.deepEqual(rifle.died, [rifle.e.id]);
  const one = kill('pistol-basic', 1);
  assert.equal(one.e.alive, true, 'pistol: one hit does not kill');
  assert.equal(one.e.health, 40);
  const two = kill('pistol-basic', 2);
  assert.equal(two.e.alive, false);

  const input = createScriptedInput();
  const g = makeHeadlessGame({
    config, input,
    map: testMap({ walls: [{ x1: -5, z1: -5, x2: 5, z2: -5, height: 4, thickness: 0.3 }] }),
  });
  const e = g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -10 }, yaw: 0 });
  g.player.pitch = 0.1;
  input.tap('fire');
  run(g, 0.5);
  assert.equal(e.alive, true, 'the wall took the bullet');
});

test('enemy bullets and sight ignore a dead enemy; a dead enemy does not shoot', () => {
  const { g, e, shots } = arena();
  e.takeDamage(1000);
  run(g, 3);
  assert.equal(shots.length, 0);
  assert.equal(e.state, 'dead');
  assert.equal(g.enemies.hitTargets().length, 0);
});

test('engaged enemy that loses sight goes to where it last saw you, then settles', () => {
  const { g, e } = arena();
  run(g, 1);
  assert.equal(e.state, 'engage');
  g.player.pos.x = 30;                       // teleport out of its cone
  run(g, 3);
  assert.equal(e.state, 'investigate');
  assert.ok(e.heardAt && Math.abs(e.heardAt.x) < 1, 'heads for the last known spot, not the new one');
});

test('guard fire carries fractional ticks at a rate that does not divide 60 Hz', () => {
  const rpm = 325;
  const { g, shots } = arena({ tweak: (def) => { def.fire.rpm = rpm; } });
  run(g, 4);
  assert.ok(shots.length >= 19);
  const ideal = (shots.length - 1) * 60 / rpm;
  assert.ok(Math.abs(shots.at(-1)!.time - shots[0].time - ideal) <= g.dt);
});

test('explicit actor IDs are unique across managers and never shadow generated IDs', () => {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ input, map: testMap() });
  const first = g.enemies.spawn({ id: 'guard-1', position: { x: 4, z: -6 } });
  const second = g.enemies.spawn({ position: { x: 0, z: -6 } });
  assert.notEqual(first.id, second.id);
  assert.throws(() => g.enemies.spawn({ id: second.id, position: { x: 0, z: -8 } }), /duplicate actor id/);
  assert.throws(() => g.civilians.spawn({ id: first.id, position: { x: 2, z: -8 } }), /duplicate actor id/);
  assert.throws(() => g.civilians.spawn({ id: 'player', position: { x: 2, z: -8 } }), /duplicate actor id/);
  input.tap('fire');
  step(g);
  assert.equal(first.alive, true);
  assert.equal(second.alive, false);
});

test('cylinder hits choose the closest volume and preserve the later target on a tie', () => {
  const origin = P(0, 1, 0);
  const dir = P(0, 0, -1);
  const body = { position: P(0, 0, -5), radius: 1, height: 2 };
  const multi = { hitVolumes: () => [
    { x: 0, z: -5, r: 1, y0: 0, y1: 2 },
    { x: 0, z: -8, r: 1, y0: 0, y1: 2 },
  ] };
  assert.equal(castCylinderTargets(origin, dir, 3, [multi, body]), null);
  assert.equal(castCylinderTargets(origin, dir, 4, [multi, body])?.target, body);
  const hit = castCylinderTargets(origin, dir, 10, [body, multi])!;
  assert.equal(hit.target, multi);
  assert.equal(hit.hit.t, 4);
});
