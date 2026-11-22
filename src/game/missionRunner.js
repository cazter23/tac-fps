// Owns the event subscriptions and terminal state of one fixed-step attempt.
import { createObjectives } from '../mission/objectives.js';
import { createPhases } from '../mission/phases.js';
import { createRunStats } from '../mission/runStats.js';
import { createAlertSystem } from '../stealth/alert.js';

export function createMissionRunner(g, mission) {
  const { events } = g;
  const objectives = createObjectives(mission.objectives, events);
  const phases = createPhases(events, { skipRecon: true }); // TODO: run recon when the drone is playable.
  const stats = createRunStats(events, { missionId: mission.id, objectives: mission.objectives, now: () => g.time });
  const hostages = g.civilians.list.filter(c => c.role === 'hostage');
  const extraction = mission.extractionPoint.position;
  const { radius, heightTolerance } = g.config.game.extraction;
  const arrivals = new Set();
  const reinforcementSites = Object.keys(mission.reinforcementSpawns ?? {});
  let radio;   // { line, until }: the handler line on screen
  const reinforcementSite = new Map();   // reinforcement enemy id -> the site it came in by
  const warned = new Map();              // site -> the handler line that announced it
  let deathRecap = null;                 // { by, text } once the player has died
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
  // Handler radio: one-way lines from mission data telling the player what the compound is
  // doing (Suspicious, Alarm, and reinforcements a few seconds before they arrive).
  function say(line) {
    if (!line) return;
    radio = { line, until: g.time + g.config.stealth.handlerLineSeconds };
    events.emit('handler-radio', { line });
  }
  const lines = mission.handlerRadio ?? {};
  subscriptions.push(
    events.on('alert-changed', ({ level }) => say(lines[level])),
    events.on('consequence-warning', ({ kind, target }) => {
      if (kind !== 'reinforcements') return;
      const site = target ?? reinforcementSites[0];
      const line = lines.reinforcements?.[site];
      if (line) warned.set(site, line);
      say(line);
    }),
    // What killed the player, for the result screen: no death from a source never mentioned.
    events.on('player-died', ({ cause }) => { deathRecap = recap(cause); }),
  );

  function recap(cause) {
    if (cause === 'out-of-bounds') return { by: 'out-of-bounds', text: 'You fell out of the area.' };
    const shooter = cause?.enemyId && g.enemies.list.find(e => e.id === cause.enemyId);
    if (!shooter) return { by: 'unknown', text: '' };
    if (!shooter.reinforcement) return { by: 'guard', text: 'Killed by a guard.' };
    const site = reinforcementSite.get(shooter.id);
    const warning = warned.get(site);
    return {
      by: 'reinforcement', site,
      text: 'Killed by a reinforcement.' + (warning ? ` The handler warned you: "${warning}"` : ''),
    };
  }
  subscriptions.push(events.on('consequence-triggered', ({ kind, target }) => {
    switch (kind) {
      case 'reinforcements': {
        const locations = mission.reinforcementSpawns ?? {};
        const site = target ?? reinforcementSites[0];
        for (const spawn of locations[site] ?? []) {
          reinforcementSite.set(g.enemies.spawn(spawn, { reinforcement: true }).id, site);
        }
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
  const alert = createAlertSystem(events, mission.alertRules, g.config.stealth);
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
    // The handler line to show now, or '' (none, or the attempt is over).
    get deathRecap() { return deathRecap; },
    get radioLine() { return !outcome && radio && g.time < radio.until ? radio.line : ''; },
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
