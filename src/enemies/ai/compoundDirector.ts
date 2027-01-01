// Compound alert memory and tactical orders. Runs on fixed-step time.
import type {
  AlertLevel,
  CivilianManager,
  CompoundOrderKind,
  CompoundResponseTuning,
  DoorSystem,
  EnemyRecord,
  EventBus,
  MissionData,
  NavGrid,
  Vec3,
} from '../../types/index.ts';
import { setCompoundOrder } from './stateMachine.ts';

interface CompoundDirectorOptions {
  list: readonly EnemyRecord[];
  events: EventBus;
  tuning: CompoundResponseTuning;
  civilians: Pick<CivilianManager, 'list'>;
  mission?: Pick<MissionData, 'objectives' | 'itemSpawns'> | null;
  nav?: NavGrid | null;
  doors?: DoorSystem | null;
}

interface LastKnownPlayer {
  position: Vec3;
  expires: number;
}

export function createCompoundDirector({ list, events, tuning, civilians, mission, nav, doors }: CompoundDirectorOptions) {
  let alertLevel: AlertLevel = 'unaware';
  let elapsed = 0;
  let lastKnownPlayer: LastKnownPlayer | undefined;        // { position, expires } shared by the compound at Alarm
  let ordersDirty = true;     // a death, spawn or clear: hand the Alarm roles out again
  let forceReassign = false;  // batch reinforcement spawns into a single forced Alarm reassignment
  let nextAssignment = 0;     // the earliest time Alarm orders are re-evaluated
  let assigned: { hunt?: Vec3; hold?: Vec3 } = {};          // the hunt and hold centres last handed out
  const distance = (a: { x: number; y?: number; z: number }, b: { x: number; y?: number; z: number }): number =>
    Math.hypot(a.x - b.x, (a.y ?? 0) - (b.y ?? 0), a.z - b.z);
  // The mission's main objective (not extraction): what Alarm holders guard.
  const objective = mission?.objectives?.find(o => !o.optional && o.target !== 'player' && o.type !== 'extract');

  function recordSighting(position: Vec3): void {
    lastKnownPlayer = { position: { ...position }, expires: elapsed + tuning.lastKnownSeconds };
  }

  function objectivePoint(): Vec3 | undefined {
    const target = objective?.target;
    const actor = [...civilians.list, ...list].find(a => a.id === target);
    if (actor?.alive) return actor.position;
    const fallback = actor && 'post' in actor ? actor.post : actor?.position;
    return mission?.itemSpawns?.find(item => item.id === target)?.position
      ?? fallback
      ?? civilians.list.find(c => c.alive && c.role === 'hostage')?.position;
  }

  // Hand `guards` spots around `center`, `searchSpacing` apart and on its floor, each one free
  // on the nav grid and reachable from where that guard stands. Each guard starts from his own
  // bearing to the centre, so they fan out instead of crossing. Spots in `claimed` are taken.
  function spreadOrders(guards: EnemyRecord[], center: Vec3 | undefined, kind: CompoundOrderKind, claimed: Vec3[]): void {
    const { searchSpacing: spacing, spreadSamples, spreadRings } = tuning;
    const maxPathChecks = tuning.maxSpreadPathChecks ?? Infinity;
    const samples = Math.max(spreadSamples, guards.length);
    const radius = Math.max(spacing, guards.length * spacing / (2 * Math.PI));
    for (const e of guards) {
      let goal: Vec3 | null = null;
      let pathChecks = 0;
      if (center) {
        const bearing = Math.atan2(e.position.z - center.z, e.position.x - center.x);
        for (let slot = 0; slot < samples * spreadRings && !goal; slot++) {
          const ring = Math.floor(slot / samples);
          const step = slot % samples;
          const angle = bearing + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 2 * Math.PI / samples;
          const r = radius + ring * spacing;
          const spot: Vec3 = { x: center.x + r * Math.cos(angle), y: center.y, z: center.z + r * Math.sin(angle) };
          if (claimed.some(point => distance(point, spot) < spacing)) continue;
          if (nav && !nav.isFree(spot.x, spot.z, spot.y)) continue;
          if (nav) {
            if (pathChecks >= maxPathChecks) break;
            pathChecks += 1;
            if (!nav.findPath(e.position, spot, { snap: e.def.nav.patrolSnap, openDoors: !!doors })) continue;
          }
          goal = spot;
        }
      }
      goal ??= { ...e.position };   // nowhere free: hold where he is
      claimed.push(goal);
      const prior = e.compoundOrder;
      if (prior?.level === alertLevel && prior.kind === kind && distance(prior.position, goal) < tuning.retargetDistance) continue;
      const scale = e.def.compoundAlert;
      setCompoundOrder(e, {
        level: alertLevel, kind, position: goal,
        speedScale: alertLevel === 'alarm' ? scale.alarmSpeedScale : scale.suspiciousSpeedScale,
      });
    }
  }

  // Suspicious: only guards within `suspiciousRadius` of the cause go and search around it; the
  // rest stay at their posts (alerted). A new cause re-picks who responds.
  function assignSuspicious(cause?: Vec3): void {
    const near = cause ? list.filter(e => e.alive && distance(e.position, cause) <= tuning.suspiciousRadius) : [];
    for (const e of list) if (e.alive && e.compoundOrder && !near.includes(e)) setCompoundOrder(e, null);
    spreadOrders(near, cause, 'search', []);
  }

  // Alarm: the `alarmResponders` regular guards nearest the last-known position hunt there with
  // every reinforcement; the rest hold around the objective. Re-run when the picture changes.
  function assignAlarm(force = false): void {
    if (!force && elapsed < nextAssignment) return;
    const hold = objectivePoint();
    const hunt = lastKnownPlayer?.position ?? hold;
    const moved = (before: Vec3 | undefined, after: Vec3 | undefined): boolean =>
      before && after ? distance(before, after) >= tuning.retargetDistance : !!before !== !!after;
    if (!force && !ordersDirty && !moved(assigned.hunt, hunt) && !moved(assigned.hold, hold)) return;
    ordersDirty = false;
    forceReassign = false;
    nextAssignment = elapsed + tuning.reassignSeconds;
    assigned = { hunt: hunt && { ...hunt }, hold: hold && { ...hold } };
    const alive = list.filter(e => e.alive);
    const regulars = alive.filter(e => !e.reinforcement);
    if (hunt) regulars.sort((a, b) => distance(a.position, hunt) - distance(b.position, hunt));
    const claimed: Vec3[] = [];
    spreadOrders([...regulars.slice(0, tuning.alarmResponders), ...alive.filter(e => e.reinforcement)], hunt, 'hunt', claimed);
    spreadOrders(regulars.slice(tuning.alarmResponders), hold, 'hold', claimed);
  }

  events.on('alert-changed', ({ level, position }) => {
    alertLevel = level;
    for (const e of list) {
      e.compoundAlerted = level !== 'unaware';
      if (level === 'alarm') e.callin = null;   // nothing left to report
      if (level === 'unaware' && e.compoundOrder) setCompoundOrder(e, null);   // stand down: back to posts
    }
    if (level === 'unaware') forceReassign = false;
    if (level === 'suspicious') {
      forceReassign = false;
      assignSuspicious(position);
    }
    if (level === 'alarm') {
      if (position && !lastKnownPlayer) recordSighting(position);   // a fresher sighting beats what was heard
      assignAlarm(true);
    }
  });
  events.on('alert-cause-updated', ({ position }) => {
    if (alertLevel === 'suspicious' && position) assignSuspicious(position);
  });

  return {
    get alertLevel(): AlertLevel {
      return alertLevel;
    },

    recordSighting,

    beginTick(dt: number): void {
      elapsed += dt;
      if (lastKnownPlayer && lastKnownPlayer.expires <= elapsed + 1e-9) lastKnownPlayer = undefined;
      if (alertLevel === 'alarm' && forceReassign) {
        forceReassign = false;
        assignAlarm(true);
      }
    },

    endTick(): void {
      if (alertLevel === 'alarm') {
        const force = forceReassign;
        forceReassign = false;
        assignAlarm(force);
      }
    },

    guardSpawned(guard: EnemyRecord): void {
      guard.compoundAlerted = alertLevel !== 'unaware';
      ordersDirty = true;
      if (alertLevel === 'alarm') forceReassign = true;
    },

    rosterChanged(): void {
      ordersDirty = true;
    },

    resetAlert(): void {
      alertLevel = 'unaware';
      lastKnownPlayer = undefined;
      elapsed = 0;
      nextAssignment = 0;
      assigned = {};
      ordersDirty = true;
      forceReassign = false;
    },
  };
}
