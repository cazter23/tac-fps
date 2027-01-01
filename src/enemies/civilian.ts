// A civilian: an unarmed bystander who cowers when things get loud or dangerous. PURE LOGIC (no
// Three.js / DOM). Hitting one is bad (see the `civilian-died` event); the objective and score
// systems decide how bad.
//
//   calm ──heard a shot / a kick, or the player (armed, close, in view) ──▶ cower  (stays down)
//
// Cowering means: it drops to a crouch (its hit cylinder is shorter, so a shot aimed at standing
// height sails over it), turns its back on the threat and stays put. `behavior: 'flee'` from the
// Mission contract is not built yet and behaves as 'cower'.
// A civilian is a valid hitscan actor: { id, position (feet), radius, height } (height is live).
import type { CivilianArchetypeDef, CivilianBehavior, CivilianRecord, CivilianRole, Vec3 } from '../types/index.ts';
import { perceiveTarget, yawTo } from './ai/perception.ts';
import type { RaycastFn } from './ai/perception.ts';

export interface CreateCivilianOptions {
  id: string;
  def: CivilianArchetypeDef;
  position: { x: number; y?: number; z: number };
  yaw?: number;
  behavior?: CivilianBehavior;
  role?: CivilianRole;
}

export function createCivilian({
  id,
  def,
  position,
  yaw = 0,
  behavior = 'cower',
  role,
}: CreateCivilianOptions): CivilianRecord {
  const c: CivilianRecord = {
    id,
    def,
    behavior,
    role,
    position: { x: position.x, y: position.y ?? 0, z: position.z },
    yaw,
    radius: def.body.radius,
    health: def.health,
    alive: true,
    state: role === 'hostage' ? 'cower' : 'calm', // calm | cower | escort | dead
    get height() {
      return c.state === 'cower' ? def.cowerHeight : def.body.height;
    },
    eye() {
      return { x: c.position.x, y: c.position.y + def.body.eye, z: c.position.z };
    },

    // Something frightening happened at `from`: drop down facing away from it.
    scare(from: Vec3): boolean {
      if (!c.alive || c.state !== 'calm') return false;
      c.state = 'cower';
      c.yaw = yawTo(from, c.position);
      return true;
    },

    // Returns true if this hit killed it.
    takeDamage(amount: number, from?: Vec3): boolean {
      if (!c.alive) return false;
      c.health -= amount;
      if (c.health > 0) {
        if (from) c.scare(from);
        return false;
      }
      c.health = 0;
      c.alive = false;
      c.state = 'dead';
      return true;
    },
  };
  return c;
}

// One tick of sight: a calm civilian who can see the player (within the archetype's short
// `vision`) cowers. `raycast` and `points` as in perception.perceiveTarget.
export function stepCivilian(c: CivilianRecord, { raycast, points }: { raycast: RaycastFn; points: Vec3[] }): boolean {
  if (!c.alive || c.state !== 'calm' || !points.length) return false;
  const seen = perceiveTarget({ raycast, eye: c.eye(), yaw: c.yaw, vision: c.def.vision, points });
  return seen ? c.scare(seen.point) : false;
}
