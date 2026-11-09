// A freed hostage follows on the existing ground nav grid. All movement and sound are fixed-step.
import { circleOverlapsBox, pushOut, raycast } from '../world/collision.js';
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
    const pos = hostage.position;
    const inDoorway = doors.list.some(door => circleOverlapsBox(pos.x, pos.z, tuning.doorwayClearance, door.box));
    const standoff = inDoorway ? tuning.doorwayFollowDistance : tuning.followDistance;
    const direct = nav.walkable(pos, player.pos);

    let waypoint = player.pos;
    escort.repathIn -= dt;
    if (!direct) {
      if (escort.repathIn <= 0) {
        escort.path = nav.findPath(pos, player.pos, { snap: tuning.navSnap }) ?? [];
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
    const { walkSpeed, slowWalkSpeed, crouchSpeedScale } = player.stats.move;
    const pace = (slow ? slowWalkSpeed : walkSpeed) * (player.crouched ? crouchSpeedScale : 1);
    const step = Math.min(pace * dt, distance - (direct ? standoff : 0));
    if (step <= 0) return;

    const x = pos.x;
    const z = pos.z;
    hostage.yaw = yawTo(pos, waypoint);
    pos.x += dx / distance * step;
    pos.z += dz / distance * step;
    pushOut(world, pos, hostage.radius, pos.y, pos.y + hostage.height);

    const walked = Math.hypot(pos.x - x, pos.z - z);
    if (walked < audio.footstepMinSpeed * dt) return;
    escort.walked += walked;
    if (escort.walked < audio.footstepStride) return;
    escort.walked -= audio.footstepStride;
    events.emit('sound', {
      position: { ...pos },
      loudness: audio.loudness.footstep * audio.hostageFootstepLoudnessScale * (slow ? audio.slowWalkFootstepScale : 1),
      type: 'footstep',
      source: hostage.id,
      pace: slow ? 'slow-walk' : 'walk',
    });
  }

  return { target, recruit, update };
}
