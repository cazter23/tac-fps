// Spawns civilians and ticks them: sight of the player, hearing of gunfire and kicks, taking
// bullets. PURE LOGIC; created and wired in game/createGame.ts. Mirrors enemyManager.ts.
import { raycast as raycastWorld } from '../world/collision.ts';
import { hearersOf } from '../sound/soundModel.ts';
import type {
  CivilianArchetypeDef,
  CivilianManager,
  CivilianPlayerAdapter,
  CivilianRecord,
  CivilianSpawnParams,
  DoorSystem,
  EventBus,
  HostageEscortTuning,
  InputAdapter,
  NavGrid,
  PlayerState,
  Vec3,
  WorldData,
} from '../types/index.ts';
import { createCivilian, stepCivilian } from './civilian.ts';
import { createHostageEscort } from './hostageEscort.ts';
import type { HostageEscortAudioConfig } from './hostageEscort.ts';

export type CivilianDefs = Record<string, CivilianArchetypeDef>;

export interface CivilianManagerOptions {
  world: Pick<WorldData, 'boxes'>;
  events: EventBus;
  defs: CivilianDefs;
  escortTuning: HostageEscortTuning;
  player: CivilianPlayerAdapter;
  allocateActorId: (archetype: string, id?: string) => string;
  nav: NavGrid;
  doors: DoorSystem;
  audio: HostageEscortAudioConfig;
}

// `player` is the same adapter enemyManager gets (alive() / head() / torso()).
export function createCivilianManager({
  world,
  events,
  defs,
  escortTuning,
  player,
  allocateActorId,
  nav,
  doors,
  audio,
}: CivilianManagerOptions): CivilianManager {
  const list: CivilianRecord[] = [];
  const escort = createHostageEscort({ world, nav, doors, events, audio, tuning: escortTuning });
  const raycast = (origin: Vec3, dir: Vec3, maxDist: number) => raycastWorld(world, origin, dir, maxDist);

  const manager: CivilianManager = {
    list,

    spawn({ archetype = 'civilian', position, yaw = 0, id, behavior, role }: CivilianSpawnParams): CivilianRecord {
      const def = Object.hasOwn(defs, archetype) ? defs[archetype] : undefined;
      if (!def) throw new Error(`unknown civilian archetype: ${archetype}`);
      const c = createCivilian({ id: allocateActorId(archetype, id), def, position, yaw, behavior, role });
      list.push(c);
      events.emit('civilian-spawned', { civilian: c });
      return c;
    },

    clear(): void {
      for (const c of list) events.emit('civilian-removed', { civilian: c });
      list.length = 0;
    },

    // `source`: who did it ('player', or the guard's id for collateral); absent for mission
    // consequences such as an execution.
    damage(c: CivilianRecord, amount: number, point?: Vec3, from?: Vec3, source?: string): void {
      const wasCalm = c.state === 'calm';
      if (!c.takeDamage(amount, from)) {
        if (wasCalm && c.state === 'cower') events.emit('civilian-scared', { civilian: c, cause: 'hit' });
        return;
      }
      events.emit('entity-died', {
        entity: c.id,
        kind: c.role === 'hostage' ? 'hostage' : 'civilian',
        position: { ...c.position },
        ...(source !== undefined && { source }),
      });
      events.emit('civilian-died', { civilian: c, point });
    },

    alive: () => list.filter((c) => c.alive),

    // Living civilians as hitscan actors (the weapon asks for these alongside the enemies).
    hitTargets: () => list.filter((c) => c.alive),

    recruitTarget: (controller: PlayerState) => escort.target(list, controller, player.head()),
    recruit: escort.recruit,

    update(g: { input: InputAdapter; player: PlayerState }, dt: number): void {
      const points = player.alive() ? [player.head(), player.torso()] : [];
      const slow = g.input.actionDown('slow-walk');
      for (const c of list) {
        if (c.state === 'escort' && player.alive()) escort.update(c, g.player, slow, dt);
        else if (stepCivilian(c, { raycast, points })) {
          events.emit('civilian-scared', { civilian: c, cause: 'sight' });
        }
      }
    },
  };

  // Loud, frightening noises (shots from anyone, a kicked door) within earshot make them cower.
  events.on('sound', (sound) => {
    const listeners = list.filter((c) => c.alive && c.state === 'calm' && c.def.scaredBy.includes(sound.type));
    for (const { listenerId, position } of hearersOf(sound, listeners)) {
      const c = list.find((x) => x.id === listenerId);
      if (c && c.scare(position)) events.emit('civilian-scared', { civilian: c, cause: sound.type });
    }
  });

  return manager;
}
