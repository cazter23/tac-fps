// Builds the whole simulation and ticks it. DOM-free and WebGL-free: it runs in Node for
// tests. main.js calls g.update(g.dt) once per fixed tick. New gameplay systems are created
// and wired HERE (pushed onto `systems` in the order they should update), never in main.js.
import { countGadgets } from '../progression/loadoutRules.js';
import { config as defaultConfig } from '../config/index.js';
import { createEventBus } from './events.js';
import { createMissionRunner } from './missionRunner.js';
import { nullInput } from '../core/input.js';
import { createRng, dirFromYawPitch, forwardFromYaw } from '../core/math.js';
import { fitsAt, raycast, supportHeight } from '../world/collision.js';
import { hasLineOfSight, yawTo } from '../enemies/ai/perception.js';
import { createPlayerHealth, onPlayerDown, wirePlayerHealth } from '../player/health.js';
import { buildWorld } from '../world/blocks.js';
import { createPlayerStats } from '../player/stats.js';
import { createPlayerController } from '../player/controller.js';
import { createRecoil } from '../weapons/recoil.js';
import { createWeapon } from '../weapons/weaponState.js';
import { createEnemyManager } from '../enemies/enemyManager.js';
import { createCivilianManager } from '../enemies/civilianManager.js';
import { createWeaponNoise } from '../weapons/noise.js';
import { createFootsteps } from '../player/footsteps.js';
import { createDoors } from '../world/door.js';
import { createNavGrid } from '../world/navGrid.js';

// options.input: anything with the input interface (core/input.js); tests pass a scripted one.
// options.map: Map data to load directly (tests); otherwise config.maps[mapId].
// options.mission: Mission data (CONTRACTS.md). options.insertionId selects a mission entry.
// options.loadout: Validated gear selection. The sandbox defaults to a single weapon.
export function createGame({
  config = defaultConfig, input = nullInput, mapId = config.game.startMap, map,
  mission = null, loadout = null, insertionId,
} = {}) {
  const events = createEventBus();
  const systems = [];   // each: { update(g, dt) } — run in order every tick
  const rng = createRng(config.game.seed);

  const selectedMap = mission?.mapId ?? mapId;
  if (!map && !Object.hasOwn(config.maps, selectedMap)) throw new Error('Map cannot be built: ' + selectedMap);
  const world = buildWorld(map ?? config.maps[selectedMap], config.worldBuild);
  const insertion = insertionId === undefined ? mission?.insertionPoints?.[0]
    : mission?.insertionPoints?.find(point => point.id === insertionId);
  if (insertionId !== undefined && !insertion) throw new Error('Unknown insertion: ' + insertionId);
  const spawn = insertion
    ? { ...insertion.position, yaw: insertion.yaw ?? world.facing(insertion.position) }
    : world.spawn;
  // Falling this far below the lowest floor ends the attempt.
  const killPlaneY = world.floors[0].y + config.game.killPlaneY;
  const player = createPlayerController({
    world,
    stats: createPlayerStats(config.feel),
    spawn,
  });
  const recoil = createRecoil(rng);
  // What enemies perceive and shoot at. Head = the (leaned) eye, so peeking a corner shows it.
  const playerTarget = {
    alive: () => g.state === 'playing',
    head() {
      const v = g.viewPose(1);
      return { x: v.x, y: v.y, z: v.z };
    },
    torso: () => ({ x: player.pos.x, y: player.pos.y + player.height() * 0.6, z: player.pos.z }),
    hitVolumes() {
      const head = playerTarget.head();
      const r = player.stats.body.headRadius;
      return [
        { x: player.pos.x, z: player.pos.z, r: player.stats.body.radius, y0: player.pos.y, y1: player.pos.y + player.height() },
        { x: head.x, z: head.z, r, y0: head.y - r, y1: head.y + r },
      ];
    },
  };
  const stats = player.stats;
  // Bodies a swinging door must not push through.
  const doors = createDoors({
    world,
    events,
    audio: config.audio,
    stats,
    tuning: config.feel.doors,
    actors: () => [
      { x: player.pos.x, z: player.pos.z, r: player.stats.body.radius, y0: player.pos.y, y1: player.pos.y + player.height() },
      ...g.civilians.list.filter(c => c.alive && c.role === 'hostage').map(c => ({
        x: c.position.x, z: c.position.z, r: c.radius, y0: c.position.y, y1: c.position.y + c.height,
      })),
      ...g.enemies.list.filter((e) => e.alive).map((e) => ({ x: e.position.x, z: e.position.z, r: e.radius, y0: e.position.y, y1: e.position.y + e.height })),
    ],
  });
  // One guard-sized grid for guards and the escorted hostage.
  const nav = createNavGrid({ world, doors: doors.list, radius: config.enemies.guard.body.radius + config.nav.clearance, cell: config.nav.cell, doorPenalty: config.nav.doorPenalty });
  const civilians = createCivilianManager({
    world, events, defs: config.enemies, player: playerTarget, allocateActorId, nav, doors, audio: config.audio,
  });
  const enemies = createEnemyManager({
    world, events, rng, defs: config.enemies, player: playerTarget, civilians, allocateActorId, mission, nav, doors,
  });
  const nextActorIds = new Map();
  createWeaponNoise({
    events,
    audio: config.audio,
    weapons: config.weapons,
    listener: () => ({ x: player.pos.x, y: player.pos.y + 1, z: player.pos.z }),
  });
  const footsteps = createFootsteps({ events, audio: config.audio });
  const makeWeapon = id => createWeapon({
    def: config.weapons[id],
    world,
    events,
    recoil,
    aim: () => g.aim(),
    applyAim: (dPitch, dYaw) => player.addAim(dPitch, dYaw),
    canFire: () => !player.vault,
    targets: () => [...enemies.hitTargets(), ...civilians.hitTargets()],
  });

  const weapons = {
    primary: makeWeapon(loadout?.primary ?? config.defaultWeaponId),
    secondary: loadout?.secondary ? makeWeapon(loadout.secondary) : null,
  };
  const carriedGadgets = Object.fromEntries(countGadgets(loadout?.gadgets ?? []));

  const g = {
    config,
    events,
    systems,
    input,
    rng,
    world,
    player,
    recoil,
    loadout,
    missionRunner: null,
    weapon: weapons.primary,
    weapons,
    gadgets: { ...carriedGadgets },
    consumablesUsed: {},
    enemies,
    civilians,
    doors,
    nav,
    health: createPlayerHealth(config.feel.health.max),
    state: 'playing',   // 'playing' | 'dead' — see player/health.js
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

    // A fresh attempt restores the player, doors and mission actors.
    restart() {
      g.missionRunner?.dispose();
      player.respawn(spawn);
      recoil.reset();
      weapons.primary.reset();
      weapons.secondary?.reset();
      g.weapon = weapons.primary;
      g.gadgets = { ...carriedGadgets };
      g.consumablesUsed = {};
      doors.reset();
      g.health.hp = g.health.max;
      enemies.clear();
      enemies.resetAlert();
      civilians.clear();
      nextActorIds.clear();
      g.tick = 0;
      g.time = 0;
      g.state = 'playing';
      startMission();
      events.emit('player-respawned', {});
    },

    // Debug hooks for main.js's debug keys and for tests. Never used by gameplay.
    debug: {
      toggleGod() {
        g.health.god = !g.health.god;
        return g.health.god;
      },
      // An enemy on the ground ahead of you, in plain view (nearer if something is in the way).
      // facing 'away' = back turned, unaware; 'player' = looking right at you.
      spawnEnemy({ archetype = 'guard', distance = 8, facing = 'away' } = {}) {
        const body = config.enemies[archetype].body;
        const f = forwardFromYaw(player.yaw);
        for (let d = distance; d >= 2; d -= 0.5) {
          const x = player.pos.x + f.x * d;
          const z = player.pos.z + f.z * d;
          const y = supportHeight(world, x, z, body.radius, player.pos.y + 0.5);
          if (y === -Infinity || !fitsAt(world, x, y, z, body.radius, body.height)) continue;
          const eye = g.aim().origin;
          if (!hasLineOfSight((o, dir, max) => raycast(world, o, dir, max), eye, { x, y: y + body.eye, z })) continue;
          const position = { x, y, z };
          return enemies.spawn({ archetype, position, yaw: facing === 'player' ? yawTo(position, player.pos) : player.yaw });
        }
        return null;
      },
      clearEnemies: () => enemies.clear(),
      // Jump to the next anchor authored in a MapGraph (holding room, posts, approaches...).
      anchor: null,
      nextAnchor() {
        const anchors = world.map.anchors ?? [];
        if (!anchors.length) return null;
        const next = anchors[(anchors.findIndex(entry => entry.id === g.debug.anchor) + 1) % anchors.length];
        player.respawn({ ...next.position, yaw: player.yaw });
        g.debug.anchor = next.id;
        return next;
      },
    },

    update(dt = g.dt) {
      if ((g.missionRunner?.outcome || g.state === 'dead') && g.input.actionPressed('reload')) g.restart();
      if (g.missionRunner?.outcome) {
        g.input.endTick();
        return;
      }
      for (const system of systems) {
        if (g.state === 'dead' && system !== enemies && system !== doors) continue;   // dead: only the world carries on
        system.update(g, dt);
        if (system === player && player.pos.y < killPlaneY) onPlayerDown(g, 'out-of-bounds');
      }
      g.input.endTick();
      g.tick += 1;
      g.time += dt;
      g.missionRunner?.update(dt);
    },
  };

  // Update order: move first, then shoot from where you now are, then settle the kick.
  systems.push(player, footsteps, { update: interact }, doors, { update: updateWeapons }, recoil, enemies, civilians);

  function updateWeapons(_g, dt) {
    const holstered = g.weapon === weapons.primary ? weapons.secondary : weapons.primary;
    if (holstered) {
      holstered.cooldown = Math.max(0, holstered.cooldown - dt);
      if (input.actionPressed('switch-weapon')) {
        g.weapon.cancelReload();
        g.weapon = holstered;
        return;
      }
    }
    g.weapon.update(g, dt);
  }

  function interact() {
    const use = input.actionPressed('interact');
    const kick = input.actionPressed('kick');
    if (!use && !kick) return;

    const hostage = kick ? null : civilians.recruitTarget(player);
    if (hostage) {
      civilians.recruit(hostage);
      return;
    }

    const door = doors.target(player);
    if (!door) return;
    const from = player.pos;
    if (kick) doors.kick(door, { from });
    else if (door.open) doors.close(door);
    else doors.open(door, { from });
  }

  function allocateActorId(archetype, requested) {
    const taken = (id) => id === 'player' || enemies.list.some((enemy) => enemy.id === id)
      || civilians.list.some((civilian) => civilian.id === id);
    if (requested != null) {
      if (taken(requested)) throw new Error(`duplicate actor id: ${requested}`);
      return requested;
    }

    let next = nextActorIds.get(archetype) ?? 1;
    let id = `${archetype}-${next}`;
    while (taken(id)) id = `${archetype}-${++next}`;
    nextActorIds.set(archetype, next + 1);
    return id;
  }

  function startMission() {
    for (const s of mission?.enemySpawns ?? []) enemies.spawn(s);
    for (const s of mission?.civilianSpawns ?? []) civilians.spawn(s);
    g.missionRunner = mission?.objectives?.length ? createMissionRunner(g, mission) : null;
  }
  wirePlayerHealth(g);
  startMission();

  return g;
}
