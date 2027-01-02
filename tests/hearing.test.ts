// Hearing wiring: what makes noise (shots, reloads, footsteps, doors), that it reaches the
// enemies the sound model says can hear it, and that they turn toward it and investigate.
// Rules, not feel: the radii and timings come from config/audio.ts and config/enemies.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config/index.ts';
import { yawTo, angleDiff } from '../src/enemies/ai/perception.ts';
import { hearSound } from '../src/enemies/ai/stateMachine.ts';
import type { GameConfig } from '../src/game/createGame.ts';
import type { DoorDef, SoundEvent, Vec3, WallDef, XZ } from '../src/types/index.ts';
import { makeHeadlessGame, createScriptedInput, run, step, testMap } from './helpers/headlessGame.ts';

const P = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const dist2d = (a: XZ, b: XZ): number => Math.hypot(a.x - b.x, a.z - b.z);

interface SetupOptions {
  walls?: WallDef[];
  doors?: DoorDef[];
  tweak?: (cfg: GameConfig) => void;
  weaponId?: string;
}

function setup({ walls = [], doors = [], tweak, weaponId }: SetupOptions = {}) {
  const cfg = structuredClone(config);
  if (weaponId) cfg.defaultWeaponId = weaponId;
  tweak?.(cfg);
  const input = createScriptedInput();
  const map = { ...testMap({ walls }), doors };
  const g = makeHeadlessGame({ config: cfg, input, map });
  const sounds: Array<SoundEvent & { time: number }> = [];
  g.events.on('sound', (s) => sounds.push({ ...s, time: g.time }));
  return { g, input, sounds, cfg };
}

// A solid wall across the arena so an enemy cannot SEE the player: only hearing can alert it.
const WALL: WallDef = { x1: -20, z1: -5, x2: 20, z2: -5, height: 4, thickness: 0.3 };

// --- who makes noise ---------------------------------------------------------------------------

test('a shot emits a gunshot at the muzzle with the configured loudness', () => {
  const { g, input, sounds, cfg } = setup();
  input.tap('fire');
  step(g, 2);
  const shot = sounds.filter((s) => s.type === 'gunshot');
  assert.equal(shot.length, 1);
  assert.equal(shot[0].loudness, cfg.audio.loudness.gunshot);
  assert.ok(Math.abs(shot[0].position.y - g.aim().origin.y) < 0.1, 'from the eye, not the feet');
  assert.equal(shot[0].source, 'player');
});

test('a suppressed weapon is quieter', () => {
  const { g, input, sounds, cfg } = setup({
    tweak: (c) => { (c.weapons['rifle-basic'] as { suppressed: boolean }).suppressed = true; },
  });
  input.tap('fire');
  step(g, 2);
  assert.equal(sounds[0].type, 'suppressed-shot');
  assert.equal(sounds[0].loudness, cfg.audio.loudness['suppressed-shot']);
  assert.ok(sounds[0].loudness < cfg.audio.loudness.gunshot);
});

test('reloading makes its (small) noise', () => {
  const { g, input, sounds, cfg } = setup();
  g.weapon.ammo = 10;
  input.tap('reload');
  step(g, 2);
  const r = sounds.find((s) => s.type === 'reload');
  assert.ok(r, 'reload sound');
  assert.equal(r.loudness, cfg.audio.loudness.reload);
});

test('walking makes a footstep every stride; slow-walk is quieter; standing is silent', () => {
  const walk = setup();
  walk.input.hold('move-forward');
  run(walk.g, 4);
  const steps = walk.sounds.filter((s) => s.type === 'footstep');
  const walked = Math.abs(walk.g.player.pos.z);
  assert.ok(steps.length >= Math.floor(walked / walk.cfg.audio.footstepStride) - 1, `${steps.length} steps over ${walked.toFixed(1)} m`);
  assert.ok(steps.length >= 3);
  assert.ok(steps.every((s) => s.loudness === walk.cfg.audio.loudness.footstep));
  assert.equal(walk.sounds.filter((s) => s.type !== 'footstep').length, 0);

  const slow = setup();
  slow.input.hold('move-forward');
  slow.input.hold('slow-walk');
  run(slow.g, 6);
  const slowSteps = slow.sounds.filter((s) => s.type === 'footstep');
  assert.ok(slowSteps.length >= 2);
  const expected = slow.cfg.audio.loudness.footstep * slow.cfg.audio.slowWalkFootstepScale;
  assert.ok(slowSteps.every((s) => Math.abs(s.loudness - expected) < 1e-9), 'scaled by slowWalkFootstepScale');
  assert.ok(expected < walk.cfg.audio.loudness.footstep);

  const still = setup();
  run(still.g, 3);
  assert.equal(still.sounds.length, 0);
});

// --- doors ----------------------------------------------------------------------------------------

const DOOR: DoorDef = { id: 'd1', x: 0, z: -2, width: 1.0, height: 2.1, thickness: 0.2, axis: 'x' };

test('a closed door blocks the player and bullets; opening it (F) is a quiet noise and clears the way', () => {
  const { g, input, sounds, cfg } = setup({
    doors: [DOOR],
    walls: [{ x1: -6, z1: -2, x2: 6, z2: -2, height: 3, thickness: 0.2, openings: [{ at: 0, width: 1.0, height: 2.1 }] }],
  });
  input.hold('move-forward');
  run(g, 3);
  assert.ok(g.player.pos.z > -2, 'closed door stops you');
  input.releaseAll();
  const door = g.doors.byId('d1')!;
  assert.equal(door.open, false);
  input.tap('interact');
  step(g, 2);
  assert.equal(door.open, true);
  const s = sounds.find((x) => x.type === 'door-open')!;
  assert.equal(s.loudness, cfg.audio.loudness['door-open']);
  assert.ok(dist2d(s.position, P(0, 0, -2)) < 0.01, 'sound comes from the door');
  input.hold('move-forward');
  run(g, 3);
  assert.ok(g.player.pos.z < -2.5, 'walked through the open doorway');
});

test('kicking a closed door opens it loudly; kicking an open door does nothing; out of reach does nothing', () => {
  const { g, input, sounds, cfg } = setup({ doors: [DOOR] });
  const door = g.doors.byId('d1')!;
  g.player.pos.z = 3;                           // 5 m away: out of reach
  input.tap('kick');
  step(g, 2);
  assert.equal(door.open, false);
  assert.equal(sounds.length, 0);
  g.player.pos.z = -0.5;                        // 1.5 m away, facing it
  input.tap('kick');
  step(g, 2);
  assert.equal(door.open, true);
  const k = sounds.find((s) => s.type === 'door-kick')!;
  assert.equal(k.loudness, cfg.audio.loudness['door-kick']);
  // Task 006: an unsuppressed shot now carries further than a kick; a kick still beats a suppressed shot.
  assert.ok(k.loudness > cfg.audio.loudness['suppressed-shot'], 'a kick is louder than a suppressed shot');
  assert.ok(k.loudness < cfg.audio.loudness.gunshot, 'a gunshot carries further than a kick');
  const before = sounds.length;
  input.tap('kick');
  step(g, 2);
  assert.equal(sounds.length, before);
});

test('a closed door hides the player from an enemy; opening it exposes them', () => {
  const { g, input } = setup({
    doors: [DOOR],
    walls: [{ x1: -30, z1: -2, x2: 30, z2: -2, height: 3, thickness: 0.2, openings: [{ at: 0, width: 1.0, height: 2.1 }] }],
  });
  g.health.god = true;
  const e = g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -9 }, yaw: Math.PI });
  g.player.pos.z = 2;
  g.player.pos.x = 0;
  run(g, 2);
  assert.equal(e.state, 'idle', 'door shut: not seen');
  g.player.pos.z = -0.5;
  input.tap('interact');
  run(g, 1.5);
  assert.equal(e.state, 'engage', 'door open: seen and engaged');
});

// --- enemies hearing ---------------------------------------------------------------------------------

interface ListenerOptions {
  x?: number;
  z?: number;
  yaw?: number;
  tweak?: (cfg: GameConfig) => void;
}

function listener({ x = 0, z = -12, yaw = 0, tweak }: ListenerOptions = {}) {
  // Enemy on the far side of the wall from the player (player is at z=0, enemy north of the wall).
  const s = setup({ walls: [WALL], tweak });
  const e = s.g.enemies.spawn({ archetype: 'guard', position: { x, z }, yaw });
  return { ...s, e };
}

test('a gunshot within range makes an unseen enemy face it, then investigate, then search, then settle', () => {
  const { g, input, e, cfg } = listener({ z: -12, yaw: 0, tweak: (c) => { c.enemies.guard.vision.range = 0.5; } });   // (blind, so it can only hear) 12 m away (inside the gunshot radius), facing north, away from the player
  assert.ok(cfg.audio.loudness.gunshot > 12);
  run(g, 1);
  assert.equal(e.state, 'idle', 'quiet so far');
  input.tap('fire');
  step(g, 1);
  assert.equal(e.state, 'alert', 'heard it');
  const toward = yawTo(e.position, e.heardAt!);
  assert.ok(dist2d(e.heardAt!, g.aim().origin) < 0.5, 'remembers where the shot came from');
  run(g, 0.2);
  assert.ok(Math.abs(angleDiff(e.yaw, toward)) < Math.abs(angleDiff(0, toward)), 'turning toward the shot');
  run(g, 1.2);
  assert.equal(e.state, 'investigate');
  const from = { ...e.position };
  run(g, 1);
  assert.ok(dist2d(e.position, from) > 1, 'walking (round the wall: navigation, not a straight line into it)');
  // The shot came from the far side of a 40 m wall, so the walk is long; it must still arrive.
  for (let i = 0; i < 60 * 40 && e.state === 'investigate'; i++) step(g, 1);
  assert.equal(e.state, 'search', 'arrived and is looking around');
  assert.ok(dist2d(e.position, e.heardAt!) <= 1.5, `arrived near the sound (${dist2d(e.position, e.heardAt!).toFixed(1)} m)`);
  run(g, cfg.enemies.guard.hearing.lookSeconds + 1);
  // Task 006: a guard with no route walks back to his post, then stands watch there.
  assert.equal(e.state, 'return', 'heading back to his post');
  for (let i = 0; i < 60 * 40 && e.state === 'return'; i++) step(g, 1);
  assert.equal(e.state, 'idle', 'back to standing watch');
  assert.ok(dist2d(e.position, e.post) < 0.5, 'at his post');
  assert.ok(Math.abs(angleDiff(e.yaw, e.post.yaw)) < 1e-3, 'facing the way he was');
});

test('out of earshot: no reaction. Slow-walk footsteps are not heard where normal ones are', () => {
  const far = listener({ z: -(config.audio.loudness.gunshot + 5) });   // just past the gunshot radius
  far.input.tap('fire');
  run(far.g, 1);
  assert.equal(far.e.state, 'idle');

  // The guard is blind (0.5 m vision) 4.5 m ahead of a walking player, so only its ears can notice.
  // First footstep lands ~2.8 m away: inside a normal step's radius (4), outside a slow one (1.6).
  const walkTest = (slow: boolean) => {
    const t = setup({ tweak: (c) => { c.enemies.guard.vision.range = 0.5; } });
    const e = t.g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -4.5 }, yaw: Math.PI });
    t.input.hold('move-forward');
    if (slow) t.input.hold('slow-walk');
    run(t.g, 2);
    return e.state;
  };
  assert.notEqual(walkTest(false), 'idle', 'a normal-pace step ~3 m away is heard');
  assert.equal(walkTest(true), 'idle', 'slow-walking at that range is not');
});

test('an engaged enemy ignores noise; a dead one cannot hear; hears about gunfire from other enemies', () => {
  const { e } = listener({});
  e.state = 'engage';
  hearSound(e, P(5, 0, 5));
  assert.equal(e.state, 'engage');
  e.state = 'idle';
  e.takeDamage(1000);
  hearSound(e, P(5, 0, 5));
  assert.equal(e.state, 'dead');

  // Two guards in the open facing each other's blind side: guard A shoots at the player (in its
  // view); guard B, 8 m off to the side and unable to see the player, hears A but A does not hear A.
  const s = setup({ walls: [{ x1: 6, z1: -30, x2: 6, z2: 30, height: 4, thickness: 0.3 }] });
  s.g.health.god = true;
  const a = s.g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -10 }, yaw: Math.PI });
  const b = s.g.enemies.spawn({ archetype: 'guard', position: { x: 9, z: -10 }, yaw: 0 });
  run(s.g, 1.2);   // before B's call-in completes and the Alarm hands out roles (task 006)
  assert.equal(a.state, 'engage');
  assert.ok(['alert', 'investigate'].includes(b.state), `B heard A's gunfire (was ${b.state})`);
  assert.ok(b.callin, 'and is calling it in');
});

test('a noise never alerts its own source, but alerts the same noise from anyone else', () => {
  const { g, e } = listener({});
  const at = { ...e.position };
  g.events.emit('sound', { position: at, loudness: 18, type: 'gunshot', source: e.id });
  assert.equal(e.state, 'idle', 'its own noise is ignored');
  g.events.emit('sound', { position: at, loudness: 18, type: 'gunshot', source: 'player' });
  assert.equal(e.state, 'alert');
});

test('the shape on the bus is the contract: position, loudness, type', () => {
  const { g, input, sounds } = setup();
  input.tap('fire');
  step(g, 2);
  const s = sounds[0];
  assert.deepEqual(Object.keys(s).sort(), ['loudness', 'position', 'source', 'time', 'type'].sort());
  for (const axis of ['x', 'y', 'z'] as const) assert.equal(typeof s.position[axis], 'number');
});
