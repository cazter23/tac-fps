// A freed hostage follows on the guards' nav grid, across floors and up and down stairs. All
// movement and sound are fixed-step.
import { raycast } from '../world/collision.ts';
import { doorBlocksStep, moveOnGround, nearDoorway, nextPathWaypoint } from './ai/locomotion.ts';
import { hasLineOfSight, inCone, yawTo } from './ai/perception.ts';
import { footstepPace, footstepScale } from '../player/footsteps.ts';
import type { FootstepAudioConfig } from '../player/footsteps.ts';
import { surfaceAt } from '../world/surface.ts';
import type {
  CivilianRecord,
  DoorSystem,
  EventBus,
  FootstepPace,
  HostageEscort,
  HostageEscortTuning,
  NavGrid,
  NavWaypoint,
  PlayerState,
  Vec3,
  WorldData,
} from '../types/index.ts';

export interface HostageEscortAudioConfig extends FootstepAudioConfig {
  hostageFootstepLoudnessScale: number;
  hostageHurryLoudnessScale: number;
}

export interface HostageEscortOptions {
  world: Pick<WorldData, 'boxes'> & Partial<Pick<WorldData, 'staticBoxes' | 'dynamicBoxes' | 'topology'>>;
  nav: NavGrid;
  doors: DoorSystem;
  events: EventBus;
  audio: HostageEscortAudioConfig;
  tuning: HostageEscortTuning;
}

interface EscortRouteState {
  path: NavWaypoint[];
  repathIn: number;
  walked: number;
  gait?: FootstepPace;
  playerSpeed?: number;
}

export function createHostageEscort({ world, nav, doors, events, audio, tuning }: HostageEscortOptions): HostageEscort {
  const routes = new WeakMap<CivilianRecord, EscortRouteState>();
  const trace = (origin: Vec3, dir: Vec3, max: number) => raycast(world, origin, dir, max);

  function target(civilians: CivilianRecord[], player: PlayerState, eye: Vec3): CivilianRecord | null {
    const { reach, facingDegrees } = player.stats.interact;
    let nearest: CivilianRecord | null = null;
    let range = reach;
    for (const c of civilians) {
      if (!c.alive || c.role !== 'hostage' || c.state !== 'cower') continue;
      const point: Vec3 = { ...c.position, y: c.position.y + c.height / 2 };
      if (!inCone(eye, player.yaw, point, { range, fovDegrees: facingDegrees * 2 })) continue;
      if (!hasLineOfSight(trace, eye, point)) continue;
      nearest = c;
      range = Math.hypot(point.x - eye.x, point.y - eye.y, point.z - eye.z);
    }
    return nearest;
  }

  function recruit(hostage: CivilianRecord): void {
    hostage.state = 'escort';
    routes.set(hostage, { path: [], repathIn: 0, walked: 0 });
  }

  function update(hostage: CivilianRecord, player: PlayerState, slow: boolean, dt: number): void {
    const escort = routes.get(hostage);
    if (!escort) return;
    // Match the player's measured pace (stance and stick alike), remembered while he stands
    // still. A step clipped short against a wall is not remembered as his pace.
    const { walkSpeed, slowWalkSpeed, crouchSpeedScale } = player.stats.move;
    const gait = footstepPace(player, slow);
    const stancePace = (slow ? slowWalkSpeed : walkSpeed) * (player.crouched ? crouchSpeedScale : 1);
    const moving = player.onGround && !player.vault && player.speed >= audio.footstepMinSpeed;
    if (escort.gait !== gait) escort.playerSpeed = undefined;
    if (moving && player.speed >= stancePace * tuning.paceSampleMinFraction) escort.playerSpeed = player.speed;
    if (moving) escort.gait = gait;
    const pos = hostage.position;
    const standoff = nearDoorway(doors, hostage, tuning.doorwayClearance)
      ? tuning.doorwayFollowDistance : tuning.followDistance;
    const direct = nav.walkable(pos, player.pos);

    let waypoint: Vec3 | undefined = player.pos;
    escort.repathIn -= dt;
    if (!direct) {
      if (escort.repathIn <= 0) {
        escort.path = nav.findPath(pos, player.pos, { snap: tuning.navSnap, openDoors: true }) ?? [];
        escort.repathIn = tuning.repathSeconds;
      }
      const sameLevel = (point: NavWaypoint): boolean =>
        Math.abs(nav.groundBelow(point) - pos.y) <= tuning.levelTolerance;
      waypoint = nextPathWaypoint(escort.path, pos, tuning.waypointRadius, sameLevel);
      if (!waypoint) return;
    } else {
      escort.path = [];
      escort.repathIn = 0;
    }

    const dx = waypoint.x - pos.x;
    const dz = waypoint.z - pos.z;
    const distance = Math.hypot(dx, dz);
    const hurrying = Math.hypot(pos.x - player.pos.x, pos.y - player.pos.y, pos.z - player.pos.z) >
      tuning.followDistance + tuning.catchUpMargin;
    const basePace = moving ? player.speed : escort.playerSpeed ?? stancePace;
    const pace = hurrying ? Math.min(basePace * tuning.catchUpPaceScale, walkSpeed * tuning.catchUpWalkCap) : basePace;
    const step = Math.min(pace * dt, distance - (direct ? standoff : 0));
    if (step <= 0) return;

    const stepX = dx / distance * step;
    const stepZ = dz / distance * step;
    const next = { x: pos.x + stepX, z: pos.z + stepZ };
    if (doorBlocksStep(doors, hostage, next, step, tuning.doorApproachFraction)) return;

    hostage.yaw = yawTo(pos, waypoint);
    const walked = moveOnGround(world, hostage, stepX, stepZ, tuning.stepHeight);
    if (walked < audio.footstepMinSpeed * dt) return;
    escort.walked += walked;
    if (escort.walked < audio.footstepStride) return;
    escort.walked -= audio.footstepStride;
    events.emit('sound', {
      position: { ...pos },
      loudness: audio.loudness.footstep * audio.hostageFootstepLoudnessScale * footstepScale(audio, escort.gait ?? gait) * (hurrying ? audio.hostageHurryLoudnessScale : 1),
      type: 'footstep',
      source: hostage.id,
      pace: escort.gait ?? gait,
      surface: surfaceAt(world, pos),
    });
  }

  return { target, recruit, update };
}
