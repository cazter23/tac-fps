// Doors: a leaf on a hinge that swings. PURE LOGIC (the swing is drawn by doorView.ts).
//
// Opening is slow (quiet, 'door-open'); kicking is fast and loud ('door-kick'). The leaf swings
// AWAY from whoever opened it, can be stopped by a body in its way, and while it moves it is a
// few small boxes in world.dynamicBoxes, so it blocks movement and sight exactly where it is.
//
// Door data (world.doors): { id, x, z, y?, width, height, thickness, axis: 'x' | 'z', hinge?: 'min' | 'max' }
//   x/z = centre of the CLOSED slab, `y` = its base (default 0; a basement door sits at its
//   floor's elevation), `axis` = which way its width runs, `hinge` = which end of the width it
//   turns on (min = the −x / −z end; default min).
//
// Door state (what other systems read):
//   open   : bool, the INTENT. true = someone opened it (it may still be swinging), false = closed
//            or closing. Set the moment it is opened/closed, so noise and AI react at once.
//   angle  : radians the leaf is actually open (0 = shut, tuning.maxAngle = fully open).
//   box    : the CLOSED slab (kept for footprints: navigation, interaction reach).
import { dirFromYawPitch, forwardFromYaw } from '../core/math.ts';
import type { Box, XZ } from '../types/common.ts';
import type { EventBus, SoundType } from '../types/events.ts';
import type {
  DoorActionOptions,
  DoorActorBody,
  DoorDef,
  DoorRecord,
  DoorSystem,
  DoorTargetPlayer,
  DoorTuning,
  WorldData,
} from '../types/world.ts';
import { circleOverlapsBox, raycast } from './collision.ts';

const DEG = Math.PI / 180;

export interface CreateDoorsOptions {
  world: Pick<WorldData, 'boxes' | 'staticBoxes' | 'dynamicBoxes' | 'doors' | 'map'>;
  events: EventBus;
  audio: { loudness: Record<string, number> };
  stats: { interact: { reach: number; nearReach: number; facingDegrees: number } };
  tuning: DoorTuning;
  actors?: () => DoorActorBody[];
}

function closedSlab(d: DoorDef): Box {
  const hx = (d.axis === 'x' ? d.width : d.thickness) / 2;
  const hz = (d.axis === 'x' ? d.thickness : d.width) / 2;
  return {
    min: { x: d.x - hx, y: d.y ?? 0, z: d.z - hz },
    max: { x: d.x + hx, y: (d.y ?? 0) + d.height, z: d.z + hz },
    kind: 'door',
    ...d.metadata,
  };
}

// Where the leaf's free end points at `angle`: cos·along + sin·dir·normal (unit vector in XZ).
export function leafDirection(door: Pick<DoorRecord, 'dir' | 'along' | 'normal'>, angle: number): XZ {
  const s = Math.sin(angle) * door.dir;
  return {
    x: Math.cos(angle) * door.along.x + s * door.normal.x,
    z: Math.cos(angle) * door.along.z + s * door.normal.z,
  };
}

// The leaf at `angle` as `segments` axis-aligned boxes (the closed leaf is just its slab).
function leafBoxes(door: DoorRecord, angle: number, segments: number): Box[] {
  if (angle <= 1e-6) return [door.box];
  const dir = leafDirection(door, angle);
  const segLen = door.width / segments;
  const out: Box[] = [];
  for (let k = 0; k < segments; k++) {
    const along = (k + 0.5) * segLen;
    const cx = door.hinge.x + dir.x * along;
    const cz = door.hinge.z + dir.z * along;
    const hx = (Math.abs(dir.x) * segLen + Math.abs(dir.z) * door.thickness) / 2;
    const hz = (Math.abs(dir.z) * segLen + Math.abs(dir.x) * door.thickness) / 2;
    out.push({
      ...door.box,
      min: { x: cx - hx, y: door.y, z: cz - hz },
      max: { x: cx + hx, y: door.y + door.height, z: cz + hz },
    });
  }
  return out;
}

// createDoors({ world, events, audio, stats, tuning, actors })
//   tuning : config.feel.doors      actors() -> [{ x, z, r, y0, y1 }] bodies a swinging door must not push
export function createDoors({ world, events, audio, stats, tuning, actors = () => [] }: CreateDoorsOptions): DoorSystem {
  const list: DoorRecord[] = [];
  const maxAngle = tuning.maxAngleDegrees * DEG;
  const passAngle = tuning.passableAngleDegrees * DEG;

  const noise = (door: DoorRecord, type: SoundType, by: string): void => {
    events.emit('sound', {
      position: { x: door.x, y: door.y + door.height / 2, z: door.z },
      loudness: audio.loudness[type] ?? 0,
      type,
      source: by,
    });
  };

  const defs = world.doors ?? ('doors' in world.map ? world.map.doors : undefined) ?? [];
  for (const def of defs) {
    const alongX = def.axis === 'x';
    const sign = def.hinge === 'max' ? -1 : 1;
    const half = def.width / 2;
    const slab = closedSlab(def);
    const door: DoorRecord = {
      id: def.id,
      x: def.x,
      z: def.z,
      y: def.y ?? 0,
      width: def.width,
      height: def.height,
      thickness: def.thickness,
      axis: def.axis,
      box: slab,
      along: alongX ? { x: sign, z: 0 } : { x: 0, z: sign },
      normal: alongX ? { x: 0, z: 1 } : { x: 1, z: 0 },
      hinge: alongX ? { x: def.x - sign * half, z: def.z } : { x: def.x, z: def.z - sign * half },
      dir: 1,                 // which side the leaf swings to (+1 / −1 along `normal`)
      open: false,
      angle: 0,
      speed: 0,               // rad/s while swinging
      boxes: [slab],          // this leaf’s current collision boxes
    };
    world.dynamicBoxes.push(slab);
    list.push(door);
  }

  const isPassable = (door: DoorRecord): boolean => door.open && door.angle >= passAngle;

  function place(door: DoorRecord, angle: number): void {
    const next = leafBoxes(door, angle, tuning.segments);
    // A leaf's segments are appended together, so they occupy one contiguous range.
    const i = world.dynamicBoxes.indexOf(door.boxes[0]);
    if (i >= 0) world.dynamicBoxes.splice(i, door.boxes.length);
    world.dynamicBoxes.push(...next);
    door.boxes = next;
    door.angle = angle;
  }

  // Would the leaf at `angle` overlap a body? (It stops rather than pushing anyone.)
  function blockedAt(door: DoorRecord, angle: number): boolean {
    const boxes = leafBoxes(door, angle, tuning.segments);
    for (const a of actors()) {
      for (const b of boxes) {
        if (b.min.y < a.y1 && b.max.y > a.y0 && circleOverlapsBox(a.x, a.z, a.r, b)) return true;
      }
    }
    return false;
  }

  // Swing away from whoever is at `from` (keeps its side if it's already part open).
  function chooseSide(door: DoorRecord, from?: XZ): void {
    if (door.angle > 1e-6 || !from) return;
    const side = (from.x - door.x) * door.normal.x + (from.z - door.z) * door.normal.z;
    door.dir = side > 0 ? -1 : 1;
  }

  function setOpen(door: DoorRecord, open: boolean, seconds: number): void {
    door.speed = maxAngle / seconds;
    if (door.open === open) return;
    door.open = open;
    events.emit('door-changed', { id: door.id, open, door });
  }

  // The nearest door in reach that the player is roughly facing (horizontal).
  function target(player: DoorTargetPlayer): DoorRecord | null {
    const { reach, nearReach, facingDegrees } = stats.interact;
    const pose = player.cameraPose?.(1);
    const eye = pose
      ? { x: pose.x, y: pose.y, z: pose.z }
      : { x: player.pos.x, y: player.pos.y + player.eye, z: player.pos.z };
    const aimedAt = raycast(world, eye, dirFromYawPitch(player.yaw, player.pitch ?? 0), reach);
    if (aimedAt) {
      const leaf = list.find((door) => door.open && door.angle > 0 && door.boxes.includes(aimedAt.box));
      if (leaf) return leaf;
    }
    const f = forwardFromYaw(player.yaw);
    const cosLimit = Math.cos(facingDegrees * DEG);
    let best: DoorRecord | null = null;
    let bestDist = reach;
    for (const door of list) {
      const dx = door.x - player.pos.x;
      const dz = door.z - player.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > bestDist) continue;
      // A door on another floor is out of reach however close it is on the plan.
      if (player.pos.y >= door.y + door.height || player.pos.y + player.height() <= door.y) continue;
      if (dist > nearReach && (dx * f.x + dz * f.z) / dist < cosLimit) continue;
      // The doorway remains a target while the leaf swings.
      const dy = door.y + door.height / 2 - eye.y;
      const length = Math.hypot(dx, dy, dz);
      if (length > 0) {
        const hit = raycast(world, eye, { x: dx / length, y: dy / length, z: dz / length }, length);
        if (hit && !door.boxes.includes(hit.box)) continue;
      }
      best = door;
      bestDist = dist;
    }
    return best;
  }

  // `by` = who is doing it (the sound's source), `from` = where they stand (which way it swings).
  const api: DoorSystem = {
    list,
    target,
    byId: (id) => list.find((d) => d.id === id),
    isPassable,
    maxAngle,

    reset() {
      for (const door of list) {
        const wasOpen = door.open;
        door.dir = 1;
        door.speed = 0;
        door.open = false;
        if (door.angle !== 0) place(door, 0);
        if (wasOpen) events.emit('door-changed', { id: door.id, open: false, door });
      }
    },

    open(door, { by = 'player', from }: DoorActionOptions = {}) {
      if (door.open) return;
      chooseSide(door, from);
      setOpen(door, true, tuning.openSeconds);
      noise(door, 'door-open', by);
    },
    close(door, { by = 'player' }: Pick<DoorActionOptions, 'by'> = {}) {
      if (!door.open) return;
      setOpen(door, false, tuning.openSeconds);
      noise(door, 'door-open', by);
    },
    kick(door, { by = 'player', from }: DoorActionOptions = {}) {
      if (door.open) return;
      chooseSide(door, from);
      setOpen(door, true, tuning.kickSeconds);
      noise(door, 'door-kick', by);
    },

    update(_g, dt) {
      for (const door of list) {
        const goal = door.open ? maxAngle : 0;
        if (door.angle === goal) continue;
        const step = door.speed * dt;
        const next = door.angle < goal ? Math.min(goal, door.angle + step) : Math.max(goal, door.angle - step);
        if (!blockedAt(door, next)) place(door, next);
      }
    },
  };
  return api;
}
