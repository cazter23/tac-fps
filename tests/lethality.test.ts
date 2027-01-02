// Mutual lethality and the death state: two enemy hits kill the player, death freezes the
// player, R restarts, god mode, and the debug spawn hook. Rules only, not feel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config/index.ts';
import type { GameConfig } from '../src/game/createGame.ts';
import { damagePlayer, onPlayerDown } from '../src/player/health.ts';
import type { EventMap, WallDef } from '../src/types/index.ts';
import { makeHeadlessGame, createScriptedInput, run, step, testMap } from './helpers/headlessGame.ts';

interface SetupOptions {
  tweak?: (cfg: GameConfig) => void;
  devMission?: boolean;
  walls?: WallDef[];
}

function setup({ tweak, devMission = false, walls = [] }: SetupOptions = {}) {
  const cfg = structuredClone(config);
  tweak?.(cfg);
  const input = createScriptedInput();
  const mission = devMission ? cfg.missions['graybox-dev'] : null;
  const g = makeHeadlessGame({ config: cfg, input, map: mission ? undefined : testMap({ walls }), mission });
  const log: { died: EventMap['player-died'][]; damaged: EventMap['player-damaged'][]; respawned: number } = {
    died: [],
    damaged: [],
    respawned: 0,
  };
  g.events.on('player-died', (e) => log.died.push(e));
  g.events.on('player-damaged', (e) => log.damaged.push(e));
  g.events.on('player-respawned', () => { log.respawned += 1; });
  return { g, input, log, cfg };
}

test('the numbers give mutual lethality: both sides die in one or two hits', () => {
  const hitsToKillPlayer = Math.ceil(config.feel.health.max / config.enemies.guard.fire.damage);
  assert.ok(hitsToKillPlayer >= 1 && hitsToKillPlayer <= 2, `player survives ${hitsToKillPlayer} hits`);
  for (const w of Object.values(config.weapons)) {
    const hitsToKillGuard = Math.ceil(config.enemies.guard.health / w.damage);
    assert.ok(hitsToKillGuard >= 1 && hitsToKillGuard <= 2, `${w.id} needs ${hitsToKillGuard} hits`);
  }
});

test('damage reduces health; the killing hit downs the player exactly once', () => {
  const { g, log } = setup();
  const dmg = g.config.enemies.guard.fire.damage;
  damagePlayer(g, dmg, 'test');
  assert.equal(g.health.hp, g.health.max - dmg);
  assert.equal(g.state, 'playing');
  damagePlayer(g, dmg, 'test');
  assert.equal(g.health.hp, 0);
  assert.equal(g.state, 'dead');
  damagePlayer(g, dmg, 'test');            // already down: ignored
  assert.equal(log.died.length, 1);
  assert.equal(log.damaged.length, 2);
});

test('death is decided in one function: onPlayerDown', () => {
  const { g, log } = setup();
  const entity: string[] = [];
  g.events.on('entity-died', (e) => entity.push(e.entity));
  onPlayerDown(g, 'because');
  assert.equal(g.state, 'dead');
  assert.deepEqual(log.died, [{ cause: 'because' }]);
  assert.deepEqual(entity, ['player']);
  onPlayerDown(g, 'again');
  assert.equal(log.died.length, 1);
});

test('a guard that sees you really does kill you, fast, then stops shooting', () => {
  const { g, log, cfg } = setup({ tweak: (c) => { c.enemies.guard.fire.aimError = 0; } });
  const e = g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -10 }, yaw: Math.PI });
  const shots: number[] = [];
  g.events.on('enemy-shot', () => shots.push(g.time));
  const f = cfg.enemies.guard;
  const limit = f.reactionSeconds + (60 / f.fire.rpm) + 0.3;     // reaction + second shot + turn slack
  run(g, limit);
  assert.equal(g.state, 'dead', 'two accurate hits within reaction + one shot interval');
  const fired = shots.length;
  run(g, 2);
  assert.equal(shots.length, fired, 'a dead player is not shot at');
  assert.equal(e.alive, true);
  assert.equal(log.died.length, 1);
});

test('first strike wins: shoot the guard during its reaction delay and you never get hit', () => {
  const { g, input, log } = setup();
  // Guard 10 m north in plain view; aim the eye at its torso and fire at once.
  const e = g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -10 }, yaw: Math.PI });
  g.player.pitch = Math.atan2(1.2 - g.aim().origin.y, 10);
  input.tap('fire');
  run(g, 0.1);
  assert.equal(e.alive, false, 'rifle: one hit');
  run(g, 2);
  assert.equal(g.state, 'playing');
  assert.equal(g.health.hp, g.health.max);
  assert.equal(log.damaged.length, 0);
});

test('while dead the player cannot move or shoot', () => {
  const { g, input } = setup();
  onPlayerDown(g, 'test');
  const before = { x: g.player.pos.x, z: g.player.pos.z, ammo: g.weapon.ammo };
  input.hold('move-forward');
  input.hold('fire');
  run(g, 1);
  assert.equal(g.player.pos.x, before.x);
  assert.equal(g.player.pos.z, before.z);
  assert.equal(g.weapon.ammo, before.ammo);
});

test('R (the reload action) after dying restarts: health, position, gun, enemies', () => {
  const { g, input, log } = setup({ devMission: true });
  assert.ok(g.missionRunner);
  const spawn = g.missionRunner.mission.insertionPoints[0].position;
  const startCount = g.enemies.list.length;
  assert.ok(startCount > 0);
  // Mess everything up first.
  g.player.pos.x += 7;
  g.weapon.ammo = 3;
  g.weapon.mags.length = 1;
  g.enemies.list[0].takeDamage(1000);
  g.debug.spawnEnemy();
  damagePlayer(g, 1000, 'test');
  assert.equal(g.state, 'dead');

  input.tap('fire');                        // not R: stays dead
  step(g, 3);
  assert.equal(g.state, 'dead');
  input.tap('reload');
  step(g, 2);
  assert.equal(g.state, 'playing');
  assert.equal(log.respawned, 1);
  assert.equal(g.health.hp, g.health.max);
  assert.ok(Math.hypot(g.player.pos.x - spawn.x, g.player.pos.z - spawn.z) < 0.01);
  assert.equal(g.weapon.ammo, g.weapon.def.magazine);
  assert.equal(g.weapon.mags.length, g.weapon.def.spareMags);
  assert.equal(g.enemies.list.length, startCount, 'fresh dev enemies, debug spawns gone');
  assert.ok(g.enemies.list.every((e) => e.alive && e.health === e.def.health));
});

test('god mode: enemy hits do nothing', () => {
  const { g } = setup({ tweak: (c) => { c.enemies.guard.fire.aimError = 0; } });
  assert.equal(g.debug.toggleGod(), true);
  g.enemies.spawn({ archetype: 'guard', position: { x: 0, z: -10 }, yaw: Math.PI });
  run(g, 3);
  assert.equal(g.state, 'playing');
  assert.equal(g.health.hp, g.health.max);
  assert.equal(g.debug.toggleGod(), false);
});

test('debug spawn: ahead of the player on open ground, facing away or at them, nearer if blocked', () => {
  const { g } = setup();
  const away = g.debug.spawnEnemy({ distance: 8, facing: 'away' });
  assert.ok(away);
  assert.ok(Math.abs(away.position.z - (g.player.pos.z - 8)) < 0.01, '8 m ahead (−Z)');
  assert.ok(Math.abs(away.position.x - g.player.pos.x) < 0.01);
  run(g, 3);
  assert.equal(away.state, 'idle', 'back turned: it has not noticed you');

  const toward = g.debug.spawnEnemy({ distance: 12, facing: 'player' });
  assert.ok(toward);
  assert.ok(Math.abs(Math.abs(toward.yaw) - Math.PI) < 0.01, 'faces back toward the player');

  const blocked = setup({ walls: [{ x1: -3, z1: -5, x2: 3, z2: -5, height: 3, thickness: 0.4 }] });
  const e = blocked.g.debug.spawnEnemy({ distance: 8 });
  assert.ok(e);
  assert.ok(e.position.z > -5, 'not spawned inside or beyond the wall');
  g.debug.clearEnemies();
  assert.equal(g.enemies.list.length, 0);
});

test('falling off the graybox ends the attempt and reload restarts it', () => {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ input });
  const causes: EventMap['player-died']['cause'][] = [];
  g.events.on('player-died', ({ cause }) => causes.push(cause));
  input.hold('move-back');
  run(g, 14);
  assert.equal(g.state, 'dead');
  assert.equal(g.health.hp, 0);
  assert.deepEqual(causes, ['out-of-bounds']);
  input.releaseAll();
  input.tap('reload');
  step(g);
  assert.equal(g.state, 'playing');
  assert.ok('playerSpawn' in g.world.map);
  assert.equal(g.player.pos.z, g.world.map.playerSpawn.z);
});

test('a guard can hit a leaned head when the torso is behind cover', () => {
  const { g, input } = setup({
    walls: [{ x1: -10, z1: -0.45, x2: 0.25, z2: -0.45, height: 3, thickness: 0.1 }],
    tweak: (cfg) => { cfg.enemies.guard.fire.aimError = 0; },
  });
  g.enemies.spawn({ position: { x: 0.38, z: -4 }, yaw: Math.PI });
  run(g, 1);
  assert.equal(g.health.hp, g.health.max);
  input.hold('lean-right');
  run(g, 2);
  assert.equal(g.state, 'dead');
});
