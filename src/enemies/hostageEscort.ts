// A freed hostage follows on the guards' nav grid, across floors and up and down stairs. All
// movement and sound are fixed-step.
import { circleOverlapsBox, groundFollow, pushOut, raycast } from '../world/collision.ts';
import { hasLineOfSight, inCone, yawTo } from './ai/perception.ts';
import { footstepPace, footstepScale } from '../player/footsteps.ts';
import type { FootstepAudioConfig } from '../player/footsteps.ts';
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
  world: Pick<WorldData, 'boxes'>;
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
    // Doors on this floor only: one right above or below is not in the way.
    const nearby = doors.list.filter(door => door.box.min.y < pos.y + hostage.height && door.box.max.y > pos.y);
    const inDoorway = nearby.some(door => circleOverlapsBox(pos.x, pos.z, tuning.doorwayClearance, door.box));
    const standoff = inDoorway ? tuning.doorwayFollowDistance : tuning.followDistance;
    const direct = nav.walkable(pos, player.pos);

    let waypoint: Vec3 | undefined = player.pos;
    escort.repathIn -= dt;
    if (!direct) {
      if (escort.repathIn <= 0) {
        escort.path = nav.findPath(pos, player.pos, { snap: tuning.navSnap, openDoors: true }) ?? [];
        escort.repathIn = tuning.repathSeconds;
      }
      while (escort.path.length && Math.hypot(escort.path[0].x - pos.x, escort.path[0].z - pos.z) <= tuning.waypointRadius) {
        escort.path.shift();
      }
      waypoint = escort.path[0];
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

    const x = pos.x;
    const z = pos.z;
    const nextX = x + dx / distance * step;
    const nextZ = z + dz / distance * step;
    // Leave room for the leaf to swing toward the escort when opened from the other side.
    if (nearby.some(door => {
      if (doors.isPassable(door)) return false;
      const across = (x - door.x) * door.normal.x + (z - door.z) * door.normal.z;
      const ahead = (nextX - door.x) * door.normal.x + (nextZ - door.z) * door.normal.z;
      const along = (nextX - door.x) * door.along.x + (nextZ - door.z) * door.along.z;
      // Only a door being walked AT: passing along its wall (a side door on a narrow landing) is fine.
      const closing = Math.abs(across) - Math.abs(ahead) > step * tuning.doorApproachFraction;
      return Math.abs(along) <= door.width / 2 + hostage.radius
        && (closing || across * ahead <= 0)
        && Math.hypot(nextX - door.hinge.x, nextZ - door.hinge.z) < door.width + door.thickness / 2 + hostage.radius;
    })) return;

    hostage.yaw = yawTo(pos, waypoint);
    pos.x = nextX;
    pos.z = nextZ;
    pushOut(world, pos, hostage.radius, pos.y + tuning.stepHeight, pos.y + hostage.height);
    groundFollow(world, pos, hostage.radius, tuning.stepHeight);

    const walked = Math.hypot(pos.x - x, pos.z - z);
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
    });
  }

  return { target, recruit, update };
}
