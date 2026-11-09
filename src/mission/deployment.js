import { game } from '../config/game.js';
import { createJsonStorage } from '../progression/storage.js';
import { settleContract } from '../progression/economy.js';

export function createDeploymentStore(storage = globalThis.sessionStorage) {
  const record = createJsonStorage(game.deploymentKey, storage);

  function read() {
    const value = record.read();
    return typeof value?.id === 'string' && value.contract?.missionId === value.missionId
      && typeof value.missionId === 'string' && typeof value.insertionId === 'string'
      && typeof value.loadout?.primary === 'string' && Array.isArray(value.loadout.gadgets)
      ? value : null;
  }

  return {
    read,
    start({ contract, insertionId, loadout, briefing, truth }, id = globalThis.crypto.randomUUID()) {
      record.write({ id, contract, missionId: contract.missionId, insertionId, loadout, briefing, truth });
    },
    finish(id, result) {
      const deployment = read();
      if (deployment?.id !== id || result.missionId !== deployment.missionId) {
        throw new Error('Result does not match the current deployment');
      }
      if (!deployment.result) record.write({ ...deployment, result });
    },
    clear() { record.write(null); },
  };
}

export function settleDeployment(profile, { id, contract, loadout, result }) {
  const previous = profile.settlementReceipt(id);
  if (previous) return { profile: profile.load(), invoice: previous };
  const settlement = settleContract(profile.load(), result, contract, loadout);
  profile.saveSettlement(settlement.profile, id, settlement.invoice);
  return settlement;
}
