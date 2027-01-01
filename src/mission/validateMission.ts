import { alertLevels, consequenceTargetRequired } from '../stealth/alert.ts';
import { EVENTS } from '../game/events.ts';
import type { AlertLevel, ConsequenceKind } from '../types/index.ts';

const eventNames = new Set<string>(Object.values(EVENTS));

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const string = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const position = (value: unknown): boolean =>
  record(value) && ['x', 'y', 'z'].every(axis => Number.isFinite(value[axis]));

type RowVisitor = (row: Record<string, unknown>, path: string) => void;

export function validateMission(mission: unknown): string[] {
  const errors: string[] = [];
  const ids = new Set<string>(['player']);
  const entities = new Set<string>(['player']);
  const reachableEntities = new Set<string>(['player']);
  const objectives = new Set<string>();
  const check = (valid: boolean, path: string, expected: string): boolean => {
    if (!valid) errors.push(`${path}: ${expected}`);
    return valid;
  };

  function rows(value: unknown, path: string, visit: RowVisitor, required = false): void {
    if (!check(Array.isArray(value), path, 'expected an array')) return;
    const list = value as unknown[];
    if (required) check(list.length > 0, path, 'expected at least one entry');
    for (const [index, row] of list.entries()) {
      const entry = `${path}[${index}]`;
      if (check(record(row), entry, 'expected an object')) visit(row as Record<string, unknown>, entry);
    }
  }

  function id(value: unknown, path: string, seen: Set<string>): void {
    if (check(string(value), path, 'expected a nonempty id')) {
      check(!seen.has(value as string), path, `duplicate id "${value}"`);
      seen.add(value as string);
    }
  }

  function condition(value: unknown, path: string): void {
    if (!check(record(value), path, 'expected an event condition')) return;
    const conditionRecord = value as Record<string, unknown>;
    check(eventNames.has(conditionRecord.event as string), `${path}.event`, 'expected a known event name');
    if (Object.hasOwn(conditionRecord, 'entity')) {
      check(entities.has(conditionRecord.entity as string), `${path}.entity`, 'expected a declared entity id');
    }
    if (conditionRecord.event === EVENTS.entityReached) {
      check(reachableEntities.has(conditionRecord.entity as string), `${path}.entity`, 'expected the player or a hostage spawn');
    }
  }

  if (!check(record(mission), 'mission', 'expected an object')) return errors;
  const missionRecord = mission as Record<string, unknown>;
  for (const key of ['id', 'name', 'mapId', 'timeOfDay']) {
    check(string(missionRecord[key]), key, 'expected a nonempty string');
  }
  check(Number.isSafeInteger(missionRecord.difficulty) && (missionRecord.difficulty as number) > 0,
    'difficulty', 'expected a positive integer tier');
  if (missionRecord.briefingText !== undefined) {
    check(string(missionRecord.briefingText), 'briefingText', 'expected a nonempty string');
  }

  function spawn(row: Record<string, unknown>, path: string): void {
    id(row.id, `${path}.id`, ids);
    if (string(row.id)) entities.add(row.id);
    check(position(row.position), `${path}.position`, 'expected finite x, y and z coordinates');
  }

  function checkPatrolRoute(value: unknown, path: string): void {
    if (value !== undefined
        && check(Array.isArray(value), `${path}.patrolRoute`, 'expected an array of positions')) {
      for (const [index, point] of (value as unknown[]).entries()) {
        check(position(point), `${path}.patrolRoute[${index}]`, 'expected finite x, y and z coordinates');
      }
    }
  }

  rows(missionRecord.enemySpawns, 'enemySpawns', (row, path) => {
    spawn(row, path);
    check(string(row.archetype), `${path}.archetype`, 'expected a nonempty archetype id');
    checkPatrolRoute(row.patrolRoute, path);
  });
  rows(missionRecord.civilianSpawns, 'civilianSpawns', (row, path) => {
    spawn(row, path);
    if (row.archetype !== undefined) {
      check(string(row.archetype), `${path}.archetype`, 'expected a nonempty archetype id');
    }
    if (row.role !== undefined) check(row.role === 'hostage', `${path}.role`, 'expected hostage');
    if (row.role === 'hostage' && string(row.id)) reachableEntities.add(row.id);
    check(['cower', 'flee'].includes(row.behavior as string), `${path}.behavior`, 'expected cower or flee');
  });
  if (missionRecord.itemSpawns !== undefined) rows(missionRecord.itemSpawns, 'itemSpawns', spawn);
  const reinforcementSites = new Set<string>();
  if (missionRecord.reinforcementSpawns !== undefined
    && check(record(missionRecord.reinforcementSpawns), 'reinforcementSpawns', 'expected an object of reinforcement spawn groups')) {
    const groups = missionRecord.reinforcementSpawns as Record<string, unknown>;
    for (const [site, group] of Object.entries(groups)) {
      if (check(string(site), 'reinforcementSpawns', 'expected a nonempty site id')) {
        reinforcementSites.add(site);
      }
      rows(group, `reinforcementSpawns.${site}`, (row, path) => {
        if (row.id !== undefined) {
          id(row.id, `${path}.id`, ids);
          if (string(row.id)) entities.add(row.id);
        }
        check(position(row.position), `${path}.position`, 'expected finite x, y and z coordinates');
        check(string(row.archetype), `${path}.archetype`, 'expected a nonempty archetype id');
        if (row.yaw !== undefined) {
          check(Number.isFinite(row.yaw), `${path}.yaw`, 'expected a finite heading');
        }
        checkPatrolRoute(row.patrolRoute, path);
      }, true);
    }
  }
  rows(missionRecord.insertionPoints, 'insertionPoints', (row, path) => {
    id(row.id, `${path}.id`, ids);
    check(position(row.position), `${path}.position`, 'expected finite x, y and z coordinates');
    check(string(row.name), `${path}.name`, 'expected a nonempty name');
    if (row.yaw !== undefined) {
      check(Number.isFinite(row.yaw), `${path}.yaw`, 'expected a finite heading');
    }
    check(string(row.exposure), `${path}.exposure`, 'expected a nonempty exposure');
  }, true);
  if (check(record(missionRecord.extractionPoint), 'extractionPoint', 'expected an extraction point')) {
    const extractionPoint = missionRecord.extractionPoint as Record<string, unknown>;
    check(position(extractionPoint.position), 'extractionPoint.position',
      'expected finite x, y and z coordinates');
  }
  if (check(record(missionRecord.intel), 'intel', 'expected an intel object')) {
    const intel = missionRecord.intel as Record<string, unknown>;
    for (const key of ['estimatedEnemies', 'notes']) {
      check(string(intel[key]), `intel.${key}`, 'expected a nonempty string');
    }
  }
  if (missionRecord.alertRules !== undefined) rows(missionRecord.alertRules, 'alertRules', (row, path) => {
    check(alertLevels.includes(row.level as AlertLevel), `${path}.level`, 'unknown alert level');
    check(Object.hasOwn(consequenceTargetRequired, row.effect as string), `${path}.effect`, 'unknown alert consequence');
    if (row.delaySeconds !== undefined) {
      check(Number.isFinite(row.delaySeconds) && (row.delaySeconds as number) >= 0,
        `${path}.delaySeconds`, 'expected a finite nonnegative delay');
    }
    const needsTarget = consequenceTargetRequired[row.effect as ConsequenceKind] === true;
    if (row.target !== undefined || needsTarget) {
      if (check(string(row.target), `${path}.target`, 'expected a nonempty target id')) {
        if (row.effect === 'reinforcements') {
          check(reinforcementSites.has(row.target as string), `${path}.target`, 'expected a declared reinforcement site');
        } else if (needsTarget) {
          check(entities.has(row.target as string), `${path}.target`, 'expected a declared entity id');
        }
      }
    }
  });
  const radio = missionRecord.handlerRadio;
  if (radio !== undefined && check(record(radio), 'handlerRadio', 'expected an object')) {
    const radioRecord = radio as Record<string, unknown>;
    for (const level of ['suspicious', 'alarm']) {
      if (radioRecord[level] !== undefined) check(string(radioRecord[level]), `handlerRadio.${level}`, 'expected a nonempty line');
    }
    if (radioRecord.reinforcements !== undefined
      && check(record(radioRecord.reinforcements), 'handlerRadio.reinforcements', 'expected lines by reinforcement site')) {
      const reinforcements = radioRecord.reinforcements as Record<string, unknown>;
      for (const [site, line] of Object.entries(reinforcements)) {
        check(Object.hasOwn(missionRecord.reinforcementSpawns ?? {}, site) && string(line),
          `handlerRadio.reinforcements.${site}`, 'expected a nonempty line for a declared reinforcement site');
      }
    }
  }
  rows(missionRecord.objectives, 'objectives', (row, path) => {
    id(row.id, `${path}.id`, objectives);
    check(['rescue', 'hvt', 'intel', 'sabotage', 'extract'].includes(row.type as string), `${path}.type`, 'unknown objective type');
    check(entities.has(row.target as string), `${path}.target`, 'expected a declared entity id');
    check(typeof row.optional === 'boolean', `${path}.optional`, 'expected a boolean');
    check(['pending', 'active', 'complete', 'failed'].includes(row.state as string), `${path}.state`, 'unknown objective state');
    condition(row.completeOn, `${path}.completeOn`);
    if (row.failOn !== undefined) condition(row.failOn, `${path}.failOn`);
  }, true);
  if (Array.isArray(missionRecord.objectives) && missionRecord.objectives.length > 0) {
    check((missionRecord.objectives as Array<Record<string, unknown> | null>)
      .some(row => row?.optional === false), 'objectives', 'expected a required objective');
  }
  return errors;
}
