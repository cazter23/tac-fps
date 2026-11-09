// Builds the whole simulation and ticks it. DOM-free and WebGL-free: it runs in Node for
// tests. main.js calls g.update(g.dt) once per fixed tick. New gameplay systems are created
// and wired HERE (pushed onto `systems` in the order they should update), never in main.js.
import { config as defaultConfig } from '../config/index.js';
import { createEventBus } from './events.js';
import { nullInput } from '../core/input.js';
import { createRng, dirFromYawPitch } from '../core/math.js';
import { buildWorld } from '../world/blocks.js';
import { createPlayerStats } from '../player/stats.js';
import { createPlayerController } from '../player/controller.js';
import { createRecoil } from '../weapons/recoil.js';
import { createWeapon } from '../weapons/weaponState.js';
import { createEnemyManager } from '../enemies/enemyManager.js';

// options.input: anything with the input interface (core/input.js); tests pass a scripted one.
// options.map: Map data to load directly (tests); otherwise config.maps[mapId].
// options.devEnemies: place config.game.devSpawns at start (main.js only; tests spawn their own).
export function createGame({ config = defaultConfig, input = nullInput, mapId = config.game.startMap, map, devEnemies = false } = {}) {
  const events = createEventBus();
  const systems = [];   // each: { update(g, dt) } — run in order every tick
  const rng = createRng(config.game.seed);

  const world = buildWorld(map ?? config.maps[mapId]);
  const player = createPlayerController({
    world,
    stats: createPlayerStats(config.feel),
    spawn: world.map.playerSpawn,
  });
  const recoil = createRecoil(rng);
  // What enemies perceive and shoot at. Head = the (leaned) eye, so peeking a corner shows it.
  const playerTarget = {
    alive: () => true,
    head() {
      const v = g.viewPose(1);
      return { x: v.x, y: v.y, z: v.z };
    },
    torso: () => ({ x: player.pos.x, y: player.pos.y + player.height() * 0.6, z: player.pos.z }),
    body: () => ({ x: player.pos.x, z: player.pos.z, r: player.stats.body.radius, y0: player.pos.y, y1: player.pos.y + player.height() }),
  };
  const enemies = createEnemyManager({ world, events, rng, defs: config.enemies, player: playerTarget });
  const weapon = createWeapon({
    def: config.weapons[config.defaultWeaponId],
    world,
    events,
    recoil,
    aim: () => g.aim(),
    applyAim: (dPitch, dYaw) => player.addAim(dPitch, dYaw),
    canFire: () => !player.vault,
    targets: () => enemies.hitTargets(),
  });

  const g = {
    config,
    events,
    systems,
    input,
    rng,
    world,
    player,
    recoil,
    weapon,
    enemies,
    dt: 1 / config.game.tickRate,
    tick: 0,        // fixed ticks run so far
    time: 0,        // simulated seconds

    // Mouse look in raw pixels; main.js calls this once per frame before the ticks.
    look(dxPixels, dyPixels) {
      player.addLook(dxPixels, dyPixels);
    },

    // The camera: player pose (interpolated) + recoil kick.
    viewPose(alpha = 1) {
      const pose = player.cameraPose(alpha);
      const kick = recoil.at(alpha);
      pose.pitch += kick.pitch;
      pose.yaw += kick.yaw;
      return pose;
    },

    // Where a shot leaves from and goes: the current eye along the current view.
    aim() {
      const v = g.viewPose(1);
      return { origin: { x: v.x, y: v.y, z: v.z }, dir: dirFromYawPitch(v.yaw, v.pitch) };
    },

    update(dt = g.dt) {
      for (const system of systems) system.update(g, dt);
      g.input.endTick();
      g.tick += 1;
      g.time += dt;
    },
  };

  // Update order: move first, then shoot from where you now are, then settle the kick.
  systems.push(player, weapon, recoil, enemies);

  if (devEnemies) for (const s of config.game.devSpawns) enemies.spawn(s);

  return g;
}
