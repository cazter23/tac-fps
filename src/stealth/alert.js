import { stealth } from '../config/stealth.js';

export const alertLevels = ['unaware', 'suspicious', 'alarm'];

export function createAlertSystem(bus, alertRules = [], _rng) {
  let level = 'unaware';
  let quietSeconds = 0;
  let disposed = false;
  const activeCalls = new Set();
  const deadGuards = new Set();
  const subscriptions = [];

  function on(name, listener) {
    subscriptions.push(bus.on(name, payload => {
      if (!disposed) listener(payload);
    }));
  }

  function changeLevel(next, cause) {
    if (level === next) return;
    const previous = level;
    level = next;
    bus.emit('alert-changed', { level, previous, cause });
  }

  function suspect(cause) {
    if (level === 'alarm') return;
    quietSeconds = 0;
    changeLevel('suspicious', cause);
  }

  for (const cause of ['body-found', 'checkin-missed', 'player-sight-lost']) {
    on(cause, () => suspect(cause));
  }
  on('investigation-ended', ({ foundCause }) => {
    if (foundCause === false) suspect('investigation-ended');
  });
  on('callin-started', ({ entity }) => {
    if (level !== 'alarm' && !deadGuards.has(entity)) activeCalls.add(entity);
  });
  on('callin-interrupted', ({ entity }) => activeCalls.delete(entity));
  on('entity-died', ({ entity }) => {
    deadGuards.add(entity);
    activeCalls.delete(entity);
  });
  on('callin-completed', ({ entity }) => {
    if (activeCalls.delete(entity)) changeLevel('alarm', 'callin-completed');
  });
  on('unsuppressed-shot-reacted', () => changeLevel('alarm', 'unsuppressed-shot-reacted'));

  return {
    get level() { return level; },

    update(dt) {
      if (disposed || level !== 'suspicious' || !Number.isFinite(dt) || dt <= 0) return;
      quietSeconds += dt;
      if (quietSeconds >= stealth.suspiciousCooldownSeconds) {
        changeLevel('unaware', 'quiet-cooldown');
      }
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      for (const unsubscribe of subscriptions) unsubscribe();
      activeCalls.clear();
      deadGuards.clear();
    },
  };
}
