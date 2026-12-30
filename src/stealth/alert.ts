import { stealth as defaultStealth } from '../config/stealth.ts';
import type { EventBus, EventListener, EventMap, EventName } from '../types/index.ts';
import type { AlertLevel, AlertRule, ConsequenceKind, Vec3 } from '../types/index.ts';

export const alertLevels: AlertLevel[] = ['unaware', 'suspicious', 'alarm'];

export const consequenceTargetRequired: Record<ConsequenceKind, boolean> = {
  'hostage-execution': true,
  'intel-wiped': true,
  reinforcements: false,
  'extraction-hot': false,
  'target-flees': true,
};

type StealthTuning = Partial<typeof defaultStealth>;

interface PendingConsequence {
  deadline: number;
  order: number;
  payload: EventMap['consequence-triggered'];
  warning?: boolean;
}

export interface AlertSystem {
  readonly level: AlertLevel;
  update(dt: number): void;
  dispose(): void;
}

// `tuning` is config.stealth (the runner passes g.config.stealth); the file is the default.
export function createAlertSystem(
  bus: EventBus,
  alertRules: AlertRule[] = [],
  tuning: StealthTuning = defaultStealth,
): AlertSystem {
  if (!Number.isFinite(tuning?.suspiciousCooldownSeconds)) throw new Error('createAlertSystem: tuning needs suspiciousCooldownSeconds');
  let level: AlertLevel = 'unaware';
  let time = 0;
  let quietDeadline = Infinity;
  let disposed = false;
  const activeCalls = new Set<string>();
  const deadGuards = new Set<string>();
  const enteredLevels = new Set<AlertLevel>();
  const pending: PendingConsequence[] = [];
  const subscriptions: Array<() => void> = [];

  function on<K extends EventName>(name: K, listener: EventListener<K>): void {
    subscriptions.push(bus.on(name, ((payload: EventMap[K]) => {
      if (!disposed) listener(payload);
    }) as EventListener<K>));
  }

  function scheduleRules(): void {
    if (enteredLevels.has(level)) return;
    enteredLevels.add(level);
    for (const [order, rule] of alertRules.entries()) {
      if (rule.level !== level) continue;
      const { effect: kind, target, delaySeconds = 0 } = rule;
      const payload: EventMap['consequence-triggered'] = target === undefined ? { kind } : { kind, target };
      // Reinforcements are announced ahead of time (the handler radio warns the player).
      if (kind === 'reinforcements' && delaySeconds > 0) {
        const lead = Math.min(delaySeconds, tuning.reinforcementWarningLeadSeconds ?? 0);
        if (lead > 0) pending.push({ deadline: time + delaySeconds - lead, order, payload, warning: true });
      }
      pending.push({ deadline: time + delaySeconds, order, payload });
    }
    pending.sort((a, b) => a.deadline - b.deadline || a.order - b.order);
  }

  function emitDueConsequences(): void {
    while (pending.length && pending[0]!.deadline <= time) {
      const { payload, warning } = pending.shift()!;
      if (warning) bus.emit('consequence-warning', payload);
      else bus.emit('consequence-triggered', payload);
    }
  }

  function changeLevel(next: AlertLevel, cause: string, position?: Vec3): void {
    if (level === next) return;
    const previous = level;
    level = next;
    if (level !== 'suspicious') quietDeadline = Infinity;
    scheduleRules();
    bus.emit('alert-changed', { level, previous, cause, ...(position && { position: { ...position } }) });
    emitDueConsequences();
  }

  function suspect(cause: string, position?: Vec3): void {
    if (level === 'alarm') return;
    quietDeadline = time + tuning.suspiciousCooldownSeconds!;
    if (level === 'suspicious' && position) bus.emit('alert-cause-updated', { cause, position: { ...position } });
    else changeLevel('suspicious', cause, position);
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    for (const unsubscribe of subscriptions) unsubscribe();
    activeCalls.clear();
    deadGuards.clear();
    pending.length = 0;
  }

  for (const cause of ['body-found', 'checkin-missed', 'player-sight-lost'] as const) {
    on(cause, (payload: { entity: string; position?: Vec3 }) => suspect(cause, payload.position));
  }
  on('investigation-ended', ({ foundCause, position }) => {
    if (foundCause === false) suspect('investigation-ended', position);
  });
  on('callin-started', ({ entity }) => {
    if (level !== 'alarm' && !deadGuards.has(entity)) activeCalls.add(entity);
  });
  on('callin-interrupted', ({ entity }) => { activeCalls.delete(entity); });
  on('entity-died', ({ entity }) => {
    deadGuards.add(entity);
    activeCalls.delete(entity);
  });
  // A heard shot is no longer an instant Alarm: the guard who heard it calls it in
  // (enemyManager), and only a call that completes raises the Alarm.
  on('callin-completed', ({ entity, position }) => {
    if (activeCalls.delete(entity)) changeLevel('alarm', 'callin-completed', position);
  });
  on('mission-ended', dispose);
  scheduleRules();
  emitDueConsequences();

  return {
    get level() { return level; },

    update(dt: number) {
      if (disposed || !Number.isFinite(dt) || dt <= 0) return;
      const endTime = time + dt;
      if (!Number.isFinite(endTime)) return;
      while (!disposed) {
        const deadline = Math.min(quietDeadline, pending[0]?.deadline ?? Infinity);
        if (deadline > endTime) break;
        time = deadline;
        if (quietDeadline === deadline) changeLevel('unaware', 'quiet-cooldown');
        else emitDueConsequences();
      }
      time = endTime;
    },

    dispose,
  };
}
