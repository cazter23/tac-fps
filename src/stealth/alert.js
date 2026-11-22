import { stealth as defaultStealth } from '../config/stealth.js';

export const alertLevels = ['unaware', 'suspicious', 'alarm'];

export const consequenceTargetRequired = {
  'hostage-execution': true,
  'intel-wiped': true,
  reinforcements: false,
  'extraction-hot': false,
  'target-flees': true,
};

// `tuning` is config.stealth (the runner passes g.config.stealth); the file is the default.
export function createAlertSystem(bus, alertRules = [], tuning = defaultStealth) {
  if (!Number.isFinite(tuning?.suspiciousCooldownSeconds)) throw new Error('createAlertSystem: tuning needs suspiciousCooldownSeconds');
  let level = 'unaware';
  let time = 0;
  let quietDeadline = Infinity;
  let disposed = false;
  const activeCalls = new Set();
  const deadGuards = new Set();
  const enteredLevels = new Set();
  const pending = [];
  const subscriptions = [];

  function on(name, listener) {
    subscriptions.push(bus.on(name, payload => {
      if (!disposed) listener(payload);
    }));
  }

  function scheduleRules() {
    if (enteredLevels.has(level)) return;
    enteredLevels.add(level);
    for (const [order, rule] of alertRules.entries()) {
      if (rule.level !== level) continue;
      const { effect: kind, target, delaySeconds = 0 } = rule;
      const payload = target === undefined ? { kind } : { kind, target };
      // Reinforcements are announced ahead of time (the handler radio warns the player).
      if (kind === 'reinforcements' && delaySeconds > 0) {
        const lead = Math.min(delaySeconds, tuning.reinforcementWarningLeadSeconds ?? 0);
        if (lead > 0) pending.push({ deadline: time + delaySeconds - lead, order, payload, warning: true });
      }
      pending.push({ deadline: time + delaySeconds, order, payload });
    }
    pending.sort((a, b) => a.deadline - b.deadline || a.order - b.order);
  }

  function emitDueConsequences() {
    while (pending.length && pending[0].deadline <= time) {
      const { payload, warning } = pending.shift();
      if (warning) bus.emit('consequence-warning', payload);
      else bus.emit('consequence-triggered', payload);
    }
  }

  function changeLevel(next, cause, position) {
    if (level === next) return;
    const previous = level;
    level = next;
    if (level !== 'suspicious') quietDeadline = Infinity;
    scheduleRules();
    bus.emit('alert-changed', { level, previous, cause, ...(position && { position: { ...position } }) });
    emitDueConsequences();
  }

  function suspect(cause, position) {
    if (level === 'alarm') return;
    quietDeadline = time + tuning.suspiciousCooldownSeconds;
    if (level === 'suspicious' && position) bus.emit('alert-cause-updated', { cause, position: { ...position } });
    else changeLevel('suspicious', cause, position);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const unsubscribe of subscriptions) unsubscribe();
    activeCalls.clear();
    deadGuards.clear();
    pending.length = 0;
  }

  for (const cause of ['body-found', 'checkin-missed', 'player-sight-lost']) {
    on(cause, ({ position }) => suspect(cause, position));
  }
  on('investigation-ended', ({ foundCause, position }) => {
    if (foundCause === false) suspect('investigation-ended', position);
  });
  on('callin-started', ({ entity }) => {
    if (level !== 'alarm' && !deadGuards.has(entity)) activeCalls.add(entity);
  });
  on('callin-interrupted', ({ entity }) => activeCalls.delete(entity));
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

    update(dt) {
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
