// Doors: closed (a collidable, sight-blocking box in the world) or open (no box). PURE LOGIC.
// M2 is deliberately minimal: opening is instant, and what matters is the NOISE — opening
// is quiet ('door-open'), kicking is loud ('door-kick'). M3 makes opening slow and swung.
//
// Door data (Map → doors): { id, x, z, width, height, thickness, axis: 'x' | 'z' }
//   x/z = centre of the slab, `axis` = which way its width runs.
// Interaction (F toggles, kick kicks a closed door) is a system run by createGame.
import { forwardFromYaw } from '../core/math.js';

function doorBox(d) {
  const hx = (d.axis === 'x' ? d.width : d.thickness) / 2;
  const hz = (d.axis === 'x' ? d.thickness : d.width) / 2;
  return {
    min: { x: d.x - hx, y: 0, z: d.z - hz },
    max: { x: d.x + hx, y: d.height, z: d.z + hz },
    kind: 'door',
  };
}

export function createDoors({ world, events, audio, stats }) {
  const list = [];

  const noise = (door, type) => {
    events.emit('sound', {
      position: { x: door.x, y: door.height / 2, z: door.z },
      loudness: audio.loudness[type] ?? 0,
      type,
      source: 'player',
    });
  };

  for (const def of world.map.doors ?? []) {
    const door = { id: def.id, x: def.x, z: def.z, width: def.width, height: def.height, thickness: def.thickness, axis: def.axis, open: false, box: doorBox(def) };
    world.boxes.push(door.box);   // closed to begin with
    list.push(door);
  }

  const setOpen = (door, open) => {
    if (door.open === open) return;
    door.open = open;
    if (open) world.boxes.splice(world.boxes.indexOf(door.box), 1);
    else world.boxes.push(door.box);
    events.emit('door-changed', { id: door.id, open, door });
  };

  // The nearest door in reach that the player is roughly facing (horizontal).
  function target(player) {
    const { reach, facingDegrees } = stats.interact;
    const f = forwardFromYaw(player.yaw);
    const cosLimit = Math.cos((facingDegrees * Math.PI) / 180);
    let best = null;
    let bestDist = reach;
    for (const door of list) {
      const dx = door.x - player.pos.x;
      const dz = door.z - player.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > bestDist) continue;
      if (dist > 0.3 && (dx * f.x + dz * f.z) / dist < cosLimit) continue;
      best = door;
      bestDist = dist;
    }
    return best;
  }

  const api = {
    list,
    byId: (id) => list.find((d) => d.id === id),

    open(door) {
      if (door.open) return;
      setOpen(door, true);
      noise(door, 'door-open');
    },
    close(door) {
      if (!door.open) return;
      setOpen(door, false);
      noise(door, 'door-open');
    },
    kick(door) {
      if (door.open) return;
      setOpen(door, true);
      noise(door, 'door-kick');
    },

    update(g) {
      const wantsUse = g.input.actionPressed('interact');
      const wantsKick = g.input.actionPressed('kick');
      if (!wantsUse && !wantsKick) return;
      const door = target(g.player);
      if (!door) return;
      if (wantsKick) api.kick(door);
      else if (door.open) api.close(door);
      else api.open(door);
    },
  };
  return api;
}
