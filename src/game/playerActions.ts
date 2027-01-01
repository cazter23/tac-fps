// Player-facing actions extracted from createGame: actor ids, weapon switching, interact priority
// and debug hooks. PURE LOGIC (no DOM/WebGL).
import type { InputAdapter } from '../types/common.ts';
import type { CivilianManager, EnemyManager, EnemyRecord } from '../types/enemies.ts';
import type { EventBus } from '../types/events.ts';
import type { PlayerState } from '../types/player.ts';
import type { DoorSystem, NamedMapGraphAnchor, WorldData } from '../types/world.ts';
import type { RecoilState } from '../weapons/recoil.ts';
import { forwardFromYaw } from '../core/math.ts';
import { fitsAt, raycast, supportHeight } from '../world/collision.ts';
import { hasLineOfSight, yawTo } from '../enemies/ai/perception.ts';
import type { Game, GameConfig, GameDebug, GameSystem, GameWeapons, SpawnEnemyOptions } from './createGame.ts';

export interface ActorIdAllocator {
  allocate(archetype: string, requested?: string): string;
  reset(): void;
}

export function createActorIdAllocator({ enemies, civilians }: {
  enemies: Pick<EnemyManager, 'list'>;
  civilians: Pick<CivilianManager, 'list'>;
}): ActorIdAllocator {
  const nextActorIds = new Map<string, number>();
  const taken = (id: string): boolean => id === 'player'
    || enemies.list.some((enemy) => enemy.id === id)
    || civilians.list.some((civilian) => civilian.id === id);
  return {
    allocate(archetype: string, requested?: string): string {
      if (requested != null) {
        if (taken(requested)) throw new Error(`duplicate actor id: ${requested}`);
        return requested;
      }
      let next = nextActorIds.get(archetype) ?? 1;
      let id = `${archetype}-${next}`;
      while (taken(id)) id = `${archetype}-${++next}`;
      nextActorIds.set(archetype, next + 1);
      return id;
    },
    reset(): void {
      nextActorIds.clear();
    },
  };
}

export interface WeaponSwitchOptions {
  game: Pick<Game, 'weapon'>;
  input: InputAdapter;
  player: Pick<PlayerState, 'vault'>;
  recoil: Pick<RecoilState, 'resetString'>;
  weapons: GameWeapons;
  events: EventBus;
}

export function createWeaponSwitchSystem({ game, input, player, recoil, weapons, events }: WeaponSwitchOptions): GameSystem {
  const weaponContext = { input };
  return {
    update(_g: Game, dt: number): void {
      const holstered = game.weapon === weapons.primary ? weapons.secondary : weapons.primary;
      if (holstered) {
        holstered.cooldown = Math.max(0, holstered.cooldown - dt);
        if (input.actionPressed('switch-weapon') && !player.vault) {
          const from = game.weapon.def.id;
          game.weapon.cancelReload();
          recoil.resetString();
          game.weapon = holstered;
          events.emit('weapon-switched', { from, to: holstered.def.id });
          return;
        }
      }
      game.weapon.update(weaponContext, dt);
    },
  };
}

export interface InteractOptions {
  input: InputAdapter;
  player: PlayerState;
  civilians: Pick<CivilianManager, 'recruitTarget' | 'recruit'>;
  doors: DoorSystem;
}

export function createInteractSystem({ input, player, civilians, doors }: InteractOptions): GameSystem {
  return {
    update(): void {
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
    },
  };
}

export interface GameDebugOptions {
  game: Pick<Game, 'health' | 'aim'>;
  config: GameConfig;
  world: WorldData;
  player: PlayerState;
  enemies: Pick<EnemyManager, 'spawn' | 'clear'>;
}

export function createGameDebug({ game, config, world, player, enemies }: GameDebugOptions): GameDebug {
  let anchor: string | null = null;
  return {
    toggleGod(): boolean {
      game.health.god = !game.health.god;
      return game.health.god;
    },
    // An enemy on the ground ahead of you, in plain view (nearer if something is in the way).
    // facing 'away' = back turned, unaware; 'player' = looking right at you.
    spawnEnemy({ archetype = 'guard', distance = 8, facing = 'away' }: SpawnEnemyOptions = {}): EnemyRecord | null {
      const enemyDefs: Record<string, typeof config.enemies[keyof typeof config.enemies]> = config.enemies;
      const body = Object.hasOwn(enemyDefs, archetype) ? enemyDefs[archetype].body : undefined;
      if (!body) return null;
      const f = forwardFromYaw(player.yaw);
      for (let d = distance; d >= 2; d -= 0.5) {
        const x = player.pos.x + f.x * d;
        const z = player.pos.z + f.z * d;
        const y = supportHeight(world, x, z, body.radius, player.pos.y + 0.5);
        if (y === -Infinity || !fitsAt(world, x, y, z, body.radius, body.height)) continue;
        const eye = game.aim().origin;
        if (!hasLineOfSight((o, dir, max) => raycast(world, o, dir, max), eye, { x, y: y + body.eye, z })) continue;
        const position = { x, y, z };
        return enemies.spawn({ archetype, position, yaw: facing === 'player' ? yawTo(position, player.pos) : player.yaw });
      }
      return null;
    },
    clearEnemies: (): void => enemies.clear(),
    get anchor(): string | null {
      return anchor;
    },
    set anchor(value: string | null) {
      anchor = value;
    },
    // Jump to the next anchor authored in a MapGraph (holding room, posts, approaches...).
    nextAnchor(): NamedMapGraphAnchor | null {
      const anchors = (world.map as { anchors?: NamedMapGraphAnchor[] }).anchors ?? [];
      if (!anchors.length) return null;
      const next = anchors[(anchors.findIndex(entry => entry.id === anchor) + 1) % anchors.length];
      player.respawn({ ...next.position, yaw: player.yaw });
      anchor = next.id;
      return next;
    },
  };
}
