// A freed hostage follows on the existing ground nav grid. All movement and sound are fixed-step.
import { circleOverlapsBox, pushOut, raycast } from '../world/collision.js';
import { footstepPace, footstepScale } from '../player/footsteps.js';
import { hasLineOfSight, inCone, yawTo } from './ai/perception.js';

export function createHostageEscort({ world, nav, doors, events, audio, tuning }) {
  const routes = new WeakMap();
  const trace = (origin, dir, max) => raycast(world, origin, dir, max);

  function target(civilians, player, eye) {
    const { reach, facingDegrees } = player.stats.interact;
    let nearest = null;
    let range = reach;
    for (const c of civilians) {
      if (!c.alive || c.role !== 'hostage' || c.state !== 'cower') continue;
      const point = { ...c.position, y: c.position.y + c.height / 2 };
      if (!inCone(eye, player.yaw, point, { range, fovDegrees: facingDegrees * 2 })) continue;
      if (!hasLineOfSight(trace, eye, point)) continue;
      nearest = c;
      range = Math.hypot(point.x - eye.x, point.y - eye.y, point.z - eye.z);
    }
    return nearest;
  }

  function recruit(hostage) {
    hostage.state = 'escort';
    routes.set(hostage, { path: [], repathIn: 0, walked: 0 });
  }

  function update(hostage, player, slow, dt) {
    const escort = routes.get(hostage);
    const gait = footstepPace(player, slow);
    const { walkSpeed, slowWalkSpeed, crouchSpeedScale } = player.stats.move;
    const stancePace = (slow ? slowWalkSpeed : walkSpeed) * (player.crouched ? crouchSpeedScale : 1);
    const moving = player.onGround && !player.vault && player.speed >= audio.footstepMinSpeed;
    if (moving && (player.speed >= stancePace * tuning.paceSampleMinFraction || escort.playerPace?.gait !== gait)) {
      escort.playerPace = { speed: player.speed, gait };
    }
    const pos = hostage.position;
    const inDoorway = doors.list.some(door => circleOverlapsBox(pos.x, pos.z, tuning.doorwayClearance, door.box));
    const standoff = inDoorway ? tuning.doorwayFollowDistance : tuning.followDistance;
    const direct = nav.walkable(pos, player.pos);

    let waypoint = player.pos;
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
    const hurrying = Math.hypot(pos.x - player.pos.x, pos.z - player.pos.z) >
      tuning.followDistance + tuning.catchUpMargin;
    const basePace = moving ? player.speed : escort.playerPace?.speed ?? stancePace;
    const pace = hurrying ? Math.min(basePace * tuning.catchUpPaceScale, walkSpeed * tuning.catchUpWalkCap) : basePace;
    const step = Math.min(pace * dt, distance - (direct ? standoff : 0));
    if (step <= 0) return;

    const x = pos.x;
    const z = pos.z;
    const nextX = x + dx / distance * step;
    const nextZ = z + dz / distance * step;
    // Leave room for the leaf to swing toward the escort when opened from the other side.
    if (doors.list.some(door => {
      if (doors.isPassable(door)) return false;
      const across = (x - door.x) * door.normal.x + (z - door.z) * door.normal.z;
      const ahead = (nextX - door.x) * door.normal.x + (nextZ - door.z) * door.normal.z;
      const along = (nextX - door.x) * door.along.x + (nextZ - door.z) * door.along.z;
      return Math.abs(along) <= door.width / 2 + hostage.radius
        && (Math.abs(ahead) < Math.abs(across) || across * ahead <= 0)
        && Math.hypot(nextX - door.hinge.x, nextZ - door.hinge.z) < door.width + door.thickness / 2 + hostage.radius;
    })) return;

    hostage.yaw = yawTo(pos, waypoint);
    pos.x = nextX;
    pos.z = nextZ;
    pushOut(world, pos, hostage.radius, pos.y, pos.y + hostage.height);

    const walked = Math.hypot(pos.x - x, pos.z - z);
    if (walked < audio.footstepMinSpeed * dt) return;
    escort.walked += walked;
    if (escort.walked < audio.footstepStride) return;
    escort.walked -= audio.footstepStride;
    const stepPace = moving ? gait : escort.playerPace?.gait ?? gait;
    events.emit('sound', {
      position: { ...pos },
      loudness: audio.loudness.footstep * audio.hostageFootstepLoudnessScale * footstepScale(audio, stepPace) * (hurrying ? audio.hostageHurryLoudnessScale : 1),
      type: 'footstep',
      source: hostage.id,
      pace: stepPace,
    });
  }

  return { target, recruit, update };
}
