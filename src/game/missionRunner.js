// Owns the event subscriptions and terminal state of one fixed-step attempt.
import { createObjectives } from '../mission/objectives.js';
import { createPhases } from '../mission/phases.js';
import { createRunStats } from '../mission/runStats.js';
import { createAlertSystem } from '../stealth/alert.js';
import { stealth as defaultStealth } from '../config/stealth.js';

export function createMissionRunner(g, mission) {
  const { events } = g;
  const tuning = g.config.stealth ?? defaultStealth;
  const objectives = createObjectives(mission.objectives, events);
  const phases = createPhases(events, { skipRecon: true }); // TODO: run recon when the drone is playable.
  const stats = createRunStats(events, { missionId: mission.id, objectives: mission.objectives, now: () => g.time });
  const hostages = g.civilians.list.filter(c => c.role === 'hostage');
  const extraction = mission.extractionPoint.position;
  const { radius, heightTolerance } = g.config.game.extraction;
  const arrivals = new Set();
  const reinforcementSpawns = new Map(Object.entries(mission.reinforcementSpawns ?? {}));
  const defaultReinforcementSite = reinforcementSpawns.keys().next().value;
  let radio;
  let deathSource = null;
  let death;
  let outcome;

  const objectiveEvents = new Set(['entity-died']);
  for (const { completeOn, failOn } of mission.objectives) {
    objectiveEvents.add(completeOn.event);
    if (failOn) objectiveEvents.add(failOn.event);
  }
  const subscriptions = [...objectiveEvents].map(name => events.on(name, payload => {
    objectives.handleEvent(name, payload);
    if (name === 'entity-died' && (payload.kind === 'player' || payload.kind === 'hostage')) {
      death ??= payload;
    }
  }));
  function showRadio(line) {
    if (line) radio = { line, until: g.time + tuning.handlerLineSeconds };
  }

  subscriptions.push(
    events.on('alert-changed', ({ level }) => {
      if (level !== 'unaware') showRadio(mission.handlerRadio?.[level]);
    }),
    events.on('consequence-warning', ({ target }) => {
      const site = target ?? defaultReinforcementSite;
      if (reinforcementSpawns.get(site)?.length) showRadio(mission.handlerRadio?.reinforcements?.[site]);
    }),
    events.on('player-died', ({ cause }) => {
      if (cause === 'out-of-bounds') deathSource = cause;
      else if (cause?.enemyId) {
        const shooter = g.enemies.list.find(enemy => enemy.id === cause.enemyId);
        deathSource = shooter?.reinforcement ? 'reinforcement' : 'guard';
      }
    }),
  );
  subscriptions.push(events.on('consequence-triggered', ({ kind, target }) => {
    switch (kind) {
      case 'reinforcements': {
        const spawns = reinforcementSpawns.get(target ?? defaultReinforcementSite);
        for (const spawn of spawns ?? []) g.enemies.spawn(spawn, { reinforcement: true });
        break;
      }
      case 'hostage-execution': {
        const hostage = hostages.find(c => c.id === target && c.alive);
        if (hostage) g.civilians.damage(hostage, hostage.health, { ...hostage.position });
        break;
      }
      default:
        // TODO: Implement intel-wiped, target-flees and extraction-hot when those missions are playable.
        console.info('Mission consequence pending implementation', kind, target);
    }
  }));

  objectives.activate();
  const alert = createAlertSystem(events, mission.alertRules, tuning);
  phases.transition('insertion');
  phases.transition('op');

  function inside(point) {
    return Math.hypot(point.x - extraction.x, point.z - extraction.z) <= radius
      && Math.abs(point.y - extraction.y) <= heightTolerance;
  }

  function reach(entity) {
    if (arrivals.has(entity)) return;
    arrivals.add(entity);
    events.emit('entity-reached', { entity, zone: 'extraction' });
  }

  function dispose() {
    for (const unsubscribe of subscriptions) unsubscribe();
    stats.dispose();
    alert.dispose();
  }

  function finish(result) {
    outcome = result;
    events.emit('mission-ended', { outcome });
    dispose();
  }

  function finishIfDead() {
    if (!death) return false;
    phases.handleDeath(death);
    finish('failed');
    return true;
  }

  return {
    mission,
    get phase() { return phases.phase; },
    get objectives() { return objectives.objectives; },
    get alertLevel() { return alert.level; },
    get outcome() { return outcome; },
    get radioLine() { return !outcome && g.time < radio?.until ? radio.line : ''; },
    get deathSource() { return deathSource; },
    get failureReason() { return death ? death.kind + '-dead' : null; },
    get stats() { return stats.snapshot; },

    update(dt) {
      if (outcome || finishIfDead()) return;
      alert.update(dt);
      if (finishIfDead()) return;

      const required = objectives.objectives.filter(objective => !objective.optional);
      if (phases.phase === 'op' && (hostages.length
        ? hostages.every(c => c.state === 'escort')
        : required.every(o => o.type === 'extract' || o.state === 'complete'))) {
        phases.transition('extraction');
      }
      if (phases.phase !== 'extraction') return;
      if (inside(g.player.pos) && hostages.every(c => c.alive && inside(c.position))) {
        for (const hostage of hostages) reach(hostage.id);
        reach('player');
      }
      if (finishIfDead()) return;
      if (objectives.objectives.filter(o => !o.optional).every(o => o.state === 'complete')) {
        phases.transition('debrief');
        finish('success');
      }
    },

    dispose,
  };
}
