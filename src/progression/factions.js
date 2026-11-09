import { factionTrust as rules } from '../config/progression.js';
import { clamp } from '../core/math.js';

const rivals = { government: 'underworld', underworld: 'government' };

export function normalizeFactionTrust(trust, strict = false) {
  const valid = value => Number.isFinite(value) && value >= rules.min && value <= rules.max;
  if (strict && !rules.factions.every(faction => valid(trust?.[faction]))) {
    throw new TypeError('Invalid faction trust');
  }
  return Object.fromEntries(rules.factions.map(faction => [
    faction, valid(trust?.[faction]) ? trust[faction] : rules.initial,
  ]));
}

export function applyMissionToTrust(profile, debrief, contract) {
  const client = contract.faction;
  if (!rules.factions.includes(client)) throw new RangeError('Unknown client faction');

  const trust = normalizeFactionTrust(profile.factionTrust);
  const rival = Object.hasOwn(rivals, client) ? rivals[client] : null;
  const civiliansKilled = debrief.civiliansKilled ?? 0;
  const clientCivilianLoss = Math.min(civiliansKilled * rules.civilianClientLossPerKill, rules.civilianClientLossCap);
  const governmentCivilianLoss = Math.min(civiliansKilled * rules.civilianGovernmentLossPerKill, rules.civilianGovernmentLossCap);
  if (debrief.outcome === 'success') {
    const clean = debrief.objectiveClean && debrief.civiliansKilled === 0;
    const resisted = rival && trust[client] + trust[rival] >= rules.combinedResistance;
    const cleanGain = resisted ? rules.oppositionLoss : rules.cleanGain;
    const gain = clean ? cleanGain : rules.messyGain;
    trust[client] += civiliansKilled > 0 ? -clientCivilianLoss : gain;
    if (rival) {
      trust[rival] -= rules.oppositionLoss;
      if (trust[client] >= rules.extreme) trust.corporate -= rules.corporateLoss;
    }
  } else {
    trust[client] -= rules.failureLoss + clientCivilianLoss;
  }
  trust.government -= governmentCivilianLoss;

  for (const faction of rules.factions) {
    trust[faction] = clamp(trust[faction], rules.min, rules.max);
  }
  if (rules.factions.every(faction => trust[faction] >= rules.high)) {
    const [lowest] = rules.factions.filter(faction => faction !== client)
      .sort((a, b) => trust[a] - trust[b]);
    trust[lowest] = rules.high - 1;
  }

  return { ...profile, factionTrust: trust };
}
