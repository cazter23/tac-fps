// Spawns civilians and ticks them: sight of the player, hearing of gunfire and kicks, taking
// bullets. PURE LOGIC; created and wired in game/createGame.js. Mirrors enemyManager.js.
import { raycast as raycastWorld } from '../world/collision.js';
import { hearersOf } from '../sound/soundModel.js';
import { createCivilian, stepCivilian } from './civilian.js';
import { createHostageEscort } from './hostageEscort.js';

// `player` is the same adapter enemyManager gets (alive() / head() / torso()).
export function createCivilianManager({ world, events, defs, player, allocateActorId, nav, doors, audio }) {
  const list = [];
  const escort = createHostageEscort({ world, nav, doors, events, audio, tuning: defs.hostageEscort });
  const raycast = (origin, dir, maxDist) => raycastWorld(world, origin, dir, maxDist);

  const manager = {
    list,

    spawn({ archetype = 'civilian', position, yaw = 0, id, behavior, role }) {
      const def = defs[archetype];
      if (!def) throw new Error(`unknown civilian archetype: ${archetype}`);
      const c = createCivilian({ id: allocateActorId(archetype, id), def, position, yaw, behavior, role });
      list.push(c);
      events.emit('civilian-spawned', { civilian: c });
      return c;
    },

    clear() {
      for (const c of list) events.emit('civilian-removed', { civilian: c });
      list.length = 0;
    },

    // `source`: who did it ('player', or the guard's id for collateral); absent for mission
    // consequences such as an execution.
    damage(c, amount, point, from, source) {
      if (!c.takeDamage(amount, from)) return;
      events.emit('entity-died', {
        entity: c.id, kind: c.role === 'hostage' ? 'hostage' : 'civilian', ...(source !== undefined && { source }),
      });
      events.emit('civilian-died', { civilian: c, point });
    },

    alive: () => list.filter((c) => c.alive),

    // Living civilians as hitscan actors (the weapon asks for these alongside the enemies).
    hitTargets: () => list.filter((c) => c.alive),

    recruitTarget: controller => escort.target(list, controller, player.head()),
    recruit: escort.recruit,

    update(g, dt) {
      const points = player.alive() ? [player.head(), player.torso()] : [];
      const slow = g.input.actionDown('slow-walk');
      for (const c of list) {
        if (c.state === 'escort' && player.alive()) escort.update(c, g.player, slow, dt);
        else stepCivilian(c, { raycast, points });
      }
    },
  };

  // Loud, frightening noises (shots from anyone, a kicked door) within earshot make them cower.
  events.on('sound', (sound) => {
    const listeners = list.filter((c) => c.alive && c.state === 'calm' && c.def.scaredBy.includes(sound.type));
    for (const { enemyId, position } of hearersOf(sound, listeners)) {
      const c = list.find((x) => x.id === enemyId);
      if (c.scare(position)) events.emit('civilian-scared', { civilian: c, cause: sound.type });
    }
  });

  // A player bullet found one.
  events.on('actor-hit', ({ actorId, damage, point }) => {
    const c = list.find((x) => x.id === actorId);
    if (c) manager.damage(c, damage, point, player.head(), 'player');
  });

  return manager;
}
