import { alertLevels, consequenceTargetRequired } from '../stealth/alert.js';
import { EVENTS } from '../game/events.js';

const eventNames = new Set(Object.values(EVENTS));

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = value => typeof value === 'string' && value.trim().length > 0;
const position = value => record(value) && ['x', 'y', 'z'].every(axis => Number.isFinite(value[axis]));

export function validateMission(mission) {
  const errors = [];
  const ids = new Set(['player']);
  const entities = new Set(['player']);
  const reachableEntities = new Set(['player']);
  const objectives = new Set();
  const check = (valid, path, expected) => {
    if (!valid) errors.push(`${path}: ${expected}`);
    return valid;
  };

  function rows(value, path, visit, required = false) {
    if (!check(Array.isArray(value), path, 'expected an array')) return;
    if (required) check(value.length > 0, path, 'expected at least one entry');
    for (const [index, row] of value.entries()) {
      const entry = `${path}[${index}]`;
      if (check(record(row), entry, 'expected an object')) visit(row, entry);
    }
  }

  function id(value, path, seen) {
    if (check(string(value), path, 'expected a nonempty id')) {
      check(!seen.has(value), path, `duplicate id "${value}"`);
      seen.add(value);
    }
  }

  function condition(value, path) {
    if (!check(record(value), path, 'expected an event condition')) return;
    check(eventNames.has(value.event), `${path}.event`, 'expected a known event name');
    if (Object.hasOwn(value, 'entity')) {
      check(entities.has(value.entity), `${path}.entity`, 'expected a declared entity id');
    }
    if (value.event === EVENTS.entityReached) {
      check(reachableEntities.has(value.entity), `${path}.entity`, 'expected the player or a hostage spawn');
    }
  }

  if (!check(record(mission), 'mission', 'expected an object')) return errors;
  for (const key of ['id', 'name', 'mapId', 'timeOfDay']) {
    check(string(mission[key]), key, 'expected a nonempty string');
  }
  check(Number.isSafeInteger(mission.difficulty) && mission.difficulty > 0,
    'difficulty', 'expected a positive integer tier');

  function spawn(row, path) {
    id(row.id, `${path}.id`, ids);
    if (string(row.id)) entities.add(row.id);
    check(position(row.position), `${path}.position`, 'expected finite x, y and z coordinates');
  }

  rows(mission.enemySpawns, 'enemySpawns', (row, path) => {
    spawn(row, path);
    check(string(row.archetype), `${path}.archetype`, 'expected a nonempty archetype id');
    if (row.patrolRoute !== undefined &&
        check(Array.isArray(row.patrolRoute), `${path}.patrolRoute`, 'expected an array of positions')) {
      for (const [index, point] of row.patrolRoute.entries()) {
        check(position(point), `${path}.patrolRoute[${index}]`, 'expected finite x, y and z coordinates');
      }
    }
  });
  rows(mission.civilianSpawns, 'civilianSpawns', (row, path) => {
    spawn(row, path);
    if (row.role !== undefined) check(row.role === 'hostage', `${path}.role`, 'expected hostage');
    if (row.role === 'hostage' && string(row.id)) reachableEntities.add(row.id);
    check(['cower', 'flee'].includes(row.behavior), `${path}.behavior`, 'expected cower or flee');
  });
  if (mission.itemSpawns !== undefined) rows(mission.itemSpawns, 'itemSpawns', spawn);
  rows(mission.insertionPoints, 'insertionPoints', (row, path) => {
    id(row.id, `${path}.id`, ids);
    check(position(row.position), `${path}.position`, 'expected finite x, y and z coordinates');
    check(string(row.name), `${path}.name`, 'expected a nonempty name');
    if (row.yaw !== undefined) {
      check(Number.isFinite(row.yaw), `${path}.yaw`, 'expected a finite heading');
    }
    check(string(row.exposure), `${path}.exposure`, 'expected a nonempty exposure');
  }, true);
  if (check(record(mission.extractionPoint), 'extractionPoint', 'expected an extraction point')) {
    check(position(mission.extractionPoint.position), 'extractionPoint.position',
      'expected finite x, y and z coordinates');
  }
  if (check(record(mission.intel), 'intel', 'expected an intel object')) {
    for (const key of ['estimatedEnemies', 'notes']) {
      check(string(mission.intel[key]), `intel.${key}`, 'expected a nonempty string');
    }
  }
  if (mission.alertRules !== undefined) rows(mission.alertRules, 'alertRules', (row, path) => {
    check(alertLevels.includes(row.level), `${path}.level`, 'unknown alert level');
    check(Object.hasOwn(consequenceTargetRequired, row.effect), `${path}.effect`, 'unknown alert consequence');
    if (row.delaySeconds !== undefined) {
      check(Number.isFinite(row.delaySeconds) && row.delaySeconds >= 0,
        `${path}.delaySeconds`, 'expected a finite nonnegative delay');
    }
    if (row.target !== undefined || consequenceTargetRequired[row.effect] === true) {
      check(string(row.target), `${path}.target`, 'expected a nonempty target id');
    }
  });
  const radio = mission.handlerRadio;
  if (radio !== undefined && check(record(radio), 'handlerRadio', 'expected an object')) {
    for (const level of ['suspicious', 'alarm']) {
      if (radio[level] !== undefined) check(string(radio[level]), `handlerRadio.${level}`, 'expected a nonempty line');
    }
    if (radio.reinforcements !== undefined && check(record(radio.reinforcements),
      'handlerRadio.reinforcements', 'expected lines by reinforcement site')) {
      for (const [site, line] of Object.entries(radio.reinforcements)) {
        check(Object.hasOwn(mission.reinforcementSpawns ?? {}, site) && string(line),
          `handlerRadio.reinforcements.${site}`, 'expected a nonempty line for a declared reinforcement site');
      }
    }
  }
  rows(mission.objectives, 'objectives', (row, path) => {
    id(row.id, `${path}.id`, objectives);
    check(['rescue', 'hvt', 'intel', 'sabotage', 'extract'].includes(row.type), `${path}.type`, 'unknown objective type');
    check(entities.has(row.target), `${path}.target`, 'expected a declared entity id');
    check(typeof row.optional === 'boolean', `${path}.optional`, 'expected a boolean');
    check(['pending', 'active', 'complete', 'failed'].includes(row.state), `${path}.state`, 'unknown objective state');
    condition(row.completeOn, `${path}.completeOn`);
    if (row.failOn !== undefined) condition(row.failOn, `${path}.failOn`);
  }, true);
  if (Array.isArray(mission.objectives) && mission.objectives.length > 0) {
    check(mission.objectives.some(row => row?.optional === false), 'objectives', 'expected a required objective');
  }
  return errors;
}
