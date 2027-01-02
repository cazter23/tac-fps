// Civilians: they cower at gunfire, kicked doors and the sight of you up close; a cowering one is
// shorter; a bullet kills one and says so; guards' bullets never touch them. Rules only; the
// ranges and heights come from config/enemies.ts -> civilian.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config/index.ts';
import { angleDiff, yawTo } from '../src/enemies/ai/perception.ts';
import type { EventMap, MissionData, SoundType, WallDef } from '../src/types/index.ts';
import { castShot } from '../src/weapons/hitscan.ts';
import { makeHeadlessGame, createScriptedInput, run, step, testMap } from './helpers/headlessGame.ts';

interface SetupOptions {
  walls?: WallDef[];
  tweak?: (cfg: typeof config) => void;
  mission?: MissionData | null;
}

function setup({ walls = [], tweak, mission = null }: SetupOptions = {}) {
  const cfg = structuredClone(config);
  tweak?.(cfg);
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, input, map: testMap({ walls }), mission });
  const log: {
    scared: EventMap['civilian-scared'][];
    died: EventMap['civilian-died'][];
    entity: EventMap['entity-died'][];
  } = { scared: [], died: [], entity: [] };
  g.events.on('civilian-scared', (e) => log.scared.push(e));
  g.events.on('civilian-died', (e) => log.died.push(e));
  g.events.on('entity-died', (e) => log.entity.push(e));
  return { g, input, cfg, log };
}
const spawn = (g: ReturnType<typeof makeHeadlessGame>, x: number, z: number, yaw = 0) => g.civilians.spawn({ position: { x, z }, yaw });
const sound = (
  g: ReturnType<typeof makeHeadlessGame>,
  type: keyof typeof config.audio.loudness & SoundType,
  x: number,
  z: number,
  source = 'player',
) => g.events.emit('sound', { position: { x, y: 1, z }, loudness: config.audio.loudness[type], type, source });

test('a civilian starts calm and standing, and is a hittable actor', () => {
  const { g, cfg } = setup();
  const c = spawn(g, 0, -10);
  assert.equal(c.state, 'calm');
  assert.equal(c.height, cfg.civilians.civilian.body.height);
  assert.ok(g.civilians.hitTargets().includes(c));
  run(g, 3);
  assert.equal(c.state, 'calm', 'nothing happening: stays calm');
});

test('a gunshot or a kicked door within earshot sends it down, facing away; quiet noises and far ones do not', () => {
  const { g, cfg, log } = setup();
  const a = spawn(g, 0, -10);
  const b = spawn(g, 5, -10);
  const far = spawn(g, 0, -60);
  const quiet = spawn(g, -5, -10);
  sound(g, 'footstep', -5, -9);                      // footsteps right next to it
  sound(g, 'door-open', -5, -9);                     // an ordinary door
  assert.equal(quiet.state, 'calm', 'ordinary noises do not scare');
  sound(g, 'gunshot', 0, 0);                         // 10 m from a, 11 m from b, far out of range of `far`
  assert.equal(a.state, 'cower');
  assert.equal(b.state, 'cower');
  assert.equal(far.state, 'calm');
  assert.equal(log.scared[0].cause, 'gunshot');
  assert.ok(Math.abs(angleDiff(a.yaw, yawTo({ x: 0, z: 0 }, a.position))) < 1e-9, 'back turned to the shot');
  assert.equal(a.height, cfg.civilians.civilian.cowerHeight);

  const k = setup();
  const c = spawn(k.g, 0, -20);
  sound(k.g, 'door-kick', 0, 0);                     // kick radius 25 reaches 20 m
  assert.equal(c.state, 'cower');
});

test('the player\'s own gunshot and a guard\'s gunfire both scare it', () => {
  const { g, input } = setup();
  const c = spawn(g, 3, -8);   // off the line of fire: the noise comes after the round lands (task 006)
  input.tap('fire');
  step(g, 2);
  assert.equal(c.state, 'cower', 'you fired');

  const t = setup();
  const d = spawn(t.g, 0, -8);
  t.g.events.emit('sound', { position: { x: 3, y: 1.6, z: -8 }, loudness: config.audio.loudness.gunshot, type: 'gunshot', source: 'guard-9' });
  assert.equal(d.state, 'cower', 'a guard fired');
});

test('seeing the player up close in plain view sends it down; behind a wall, behind its back or far away does not', () => {
  const wall = { x1: -10, z1: -6, x2: 10, z2: -6, height: 3, thickness: 0.3 };
  const near = setup();
  const seen = spawn(near.g, 0, -5, 0);              // facing north, player (origin) is behind it
  const front = spawn(near.g, 3, -4, Math.PI);       // facing south, toward the player, ~5 m
  run(near.g, 0.5);
  assert.equal(seen.state, 'calm', 'player is behind it');
  assert.equal(front.state, 'cower', 'sees the player close in front');

  const walled = setup({ walls: [wall] });
  const hidden = spawn(walled.g, 0, -8, Math.PI);    // facing the player through the wall
  run(walled.g, 1);
  assert.equal(hidden.state, 'calm');

  const far = setup();
  const distant = spawn(far.g, 0, -20, Math.PI);     // faces the player but past its 7 m sight
  run(far.g, 1);
  assert.equal(distant.state, 'calm');
});

test('cowering stays put and does not recover', () => {
  const { g } = setup();
  const c = spawn(g, 0, -10);
  sound(g, 'gunshot', 0, 0);
  const at = { ...c.position };
  run(g, 30);
  assert.equal(c.state, 'cower');
  assert.deepEqual(c.position, at);
});

test('cowering shortens the hit cylinder: a shot at standing height sails over, one low still hits', () => {
  const { g, cfg } = setup();
  const c = spawn(g, 0, -10);
  const shoot = (y: number) => castShot(g.world, { x: 0, y, z: 0 }, { x: 0, y: 0, z: -1 }, 50, [c]);
  assert.equal(shoot(1.4)?.kind, 'actor', 'standing: hit at 1.4 m');
  sound(g, 'gunshot', 0, 0);
  assert.ok(c.height < 1.4);
  assert.equal(shoot(1.4)?.kind === 'actor', false, 'cowering: 1.4 m is over its head');
  assert.equal(shoot(0.6)?.kind, 'actor', 'still hit lower down');
  assert.equal(c.height, cfg.civilians.civilian.cowerHeight);
});

test('a player bullet kills it, announces it, and the corpse is no longer a target', () => {
  const { g, input, log } = setup();
  const c = spawn(g, 0, -8);
  g.player.yaw = 0;
  g.player.pitch = Math.atan2(1.0 - 1.65, 8);        // aim at its chest
  input.tap('fire');
  step(g, 2);
  assert.equal(c.alive, false);
  assert.equal(c.state, 'dead');
  assert.equal(log.died.length, 1);
  assert.equal(log.died[0].civilian, c);
  assert.deepEqual(log.entity.map((e) => e.entity), [c.id], 'entity-died carries its id (objectives listen for that)');
  assert.ok(!g.civilians.hitTargets().includes(c));
  assert.equal(g.enemies.list.length, 0, 'not counted as an enemy');
});

test('a hit that does not kill (tweaked health) still frightens it', () => {
  const { g, input, log } = setup({ tweak: (c) => { c.civilians.civilian.health = 1000; } });
  const c = spawn(g, 0, -8);
  g.player.pitch = Math.atan2(1.0 - 1.65, 8);
  input.tap('fire');
  step(g, 2);
  assert.equal(c.alive, true);
  assert.equal(log.died.length, 0);
  assert.equal(c.state, 'cower');
});

test('guards never shoot it: their bullets only ever go for the player', () => {
  const { g } = setup();
  g.health.god = true;
  g.player.pos.z = 0;
  const c = spawn(g, 0, -4, Math.PI);                // stands between the guard and the player
  g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -12 }, yaw: Math.PI });
  run(g, 3);
  assert.equal(c.alive, true);
  assert.equal(c.health, config.civilians.civilian.health);
  assert.equal(c.state, 'cower', 'but the gunfire did frighten it');
});

test('restarting restores the graybox civilian and hostage to their starting states', () => {
  const mission = config.missions['graybox-dev'];
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config, input, mission });
  assert.equal(g.civilians.list.length, mission.civilianSpawns!.length);
  assert.ok(g.civilians.list.length >= 1);
  const c = g.civilians.list[0];
  c.takeDamage(1000);
  g.restart();
  assert.equal(g.civilians.list.length, mission.civilianSpawns!.length);
  assert.ok(g.civilians.list.every((x) => x.alive && x.state === (x.role === 'hostage' ? 'cower' : 'calm')));
});
