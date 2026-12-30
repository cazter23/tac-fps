import type { EventBus, EventMap, EventName } from '../types/events.ts';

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

export function createEventBus(): EventBus {
  const listeners = new Map<string, Set<(payload: unknown) => void>>();
  return {
    clear(): void {
      listeners.clear();
    },
    on<K extends EventName>(name: K | string, fn: ((payload: EventMap[K]) => void) | ((payload: unknown) => void)): () => void {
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
    },
    off<K extends EventName>(name: K | string, fn: ((payload: EventMap[K]) => void) | ((payload: unknown) => void)): void {
      listeners.get(name)?.delete(fn as (payload: unknown) => void);
    },
    emit<K extends EventName>(name: K | string, payload?: EventMap[K] | unknown): void {
      const set = listeners.get(name);
      if (!set) return;
      for (const fn of [...set]) fn(payload);
    },
  };
}
