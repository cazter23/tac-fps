import type { EventBus, EventListener, EventMap, EventName, EventScope } from '../types/events.ts';

// The event bus. Systems announce what happened; features listen. Every event the game
// emits is listed in EVENTS with its payload shape, so this file is the index of them all.
export const EVENTS = {
  sound: 'sound',
  entityDied: 'entity-died',
  entityReached: 'entity-reached',
  entityCaptured: 'entity-captured',
  intelExtracted: 'intel-extracted',
  shotFired: 'shot-fired',
  shotResolved: 'shot-resolved',
  shotHit: 'shot-hit',
  dryFire: 'dry-fire',
  reloadStart: 'reload-start',
  reloadDone: 'reload-done',
  reloadCancelled: 'reload-cancelled',
  weaponSwitched: 'weapon-switched',
  fireMode: 'fire-mode',
  playerVault: 'player-vault',
  actorHit: 'actor-hit',
  enemyShot: 'enemy-shot',
  playerHit: 'player-hit',
  enemySpawned: 'enemy-spawned',
  enemyRemoved: 'enemy-removed',
  doorChanged: 'door-changed',
  playerDamaged: 'player-damaged',
  playerDied: 'player-died',
  playerRespawned: 'player-respawned',
  enemyDied: 'enemy-died',
  civilianSpawned: 'civilian-spawned',
  civilianRemoved: 'civilian-removed',
  civilianScared: 'civilian-scared',
  objectiveChanged: 'objective-changed',
  tagPlaced: 'tag-placed',
  phaseChanged: 'phase-changed',
  missionEnded: 'mission-ended',
  guardBark: 'guard-bark',
  bodyFound: 'body-found',
  checkinMissed: 'checkin-missed',
  investigationEnded: 'investigation-ended',
  playerSightLost: 'player-sight-lost',
  unsuppressedShotReacted: 'unsuppressed-shot-reacted',
  callinStarted: 'callin-started',
  callinInterrupted: 'callin-interrupted',
  callinCompleted: 'callin-completed',
  takedown: 'takedown',
  alertChanged: 'alert-changed',
  alertCauseUpdated: 'alert-cause-updated',
  consequenceWarning: 'consequence-warning',
  consequenceTriggered: 'consequence-triggered',
  handlerRadio: 'handler-radio',
  civilianDied: 'civilian-died',
} as const satisfies Record<string, EventName>;

type EventHandlers = { [K in EventName]?: EventListener<K> };

export function createEventBus(beforeNotify: EventHandlers = {}): EventBus {
  const listeners = new Map<EventName, Set<(payload: unknown) => void>>();
  const on = <K extends EventName>(name: K, fn: EventListener<K>): (() => void) => {
    let set = listeners.get(name);
    if (!set) {
      set = new Set();
      listeners.set(name, set);
    }
    const wrapped = fn as (payload: unknown) => void;
    set.add(wrapped);
    return () => {
      listeners.get(name)?.delete(wrapped);
    };
  };
  return {
    clear(): void {
      listeners.clear();
      beforeNotify = {};
    },
    on,
    onAny(names: readonly EventName[], fn: (name: EventName, payload: unknown) => void): () => void {
      const unsubs = names.map(name => on(name, payload => fn(name, payload)));
      return () => {
        for (const unsub of unsubs) unsub();
      };
    },
    off<K extends EventName>(name: K, fn: EventListener<K>): void {
      listeners.get(name)?.delete(fn as (payload: unknown) => void);
    },
    emit<K extends EventName>(name: K, payload: EventMap[K]): void {
      // Game-owned state changes settle before any observers see the event.
      beforeNotify[name]?.(payload);
      const set = listeners.get(name);
      if (!set) return;
      for (const fn of [...set]) fn(payload);
    },
  };
}

export function createScope(): EventScope {
  const unsubs: Array<() => void> = [];
  return {
    add(unsubscribe: () => void): void {
      unsubs.push(unsubscribe);
    },
    on<K extends EventName>(bus: EventBus, name: K, fn: EventListener<K>): void {
      unsubs.push(bus.on(name, fn));
    },
    onAny(bus: EventBus, names: readonly EventName[], fn: (name: EventName, payload: unknown) => void): void {
      unsubs.push(bus.onAny(names, fn));
    },
    dispose(): void {
      for (const unsubscribe of unsubs) unsubscribe();
      unsubs.length = 0;
    },
  };
}
