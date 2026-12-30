import { game } from '../config/game.ts';
import { createJsonStorage } from '../progression/storage.ts';
import { settleContract } from '../progression/economy.ts';
import type {
  ContractInvoice, DebriefResult, DeploymentRecord, DeploymentStart, ProgressionState,
  Settlement, StorageAdapter,
} from '../types/index.ts';

export type { DeploymentStart, Settlement as DeploymentSettlement };

export interface DeploymentStore {
  read(): DeploymentRecord | null;
  start(data: DeploymentStart, id?: string): void;
  finish(id: string, result: DebriefResult): void;
  clear(): void;
}

export interface SettlementProfile {
  load(): ProgressionState;
  settlementReceipt(id: string): ContractInvoice | null;
  saveSettlement(state: ProgressionState, id: string, invoice: ContractInvoice): void;
}

export function createDeploymentStore(storage: StorageAdapter = globalThis.sessionStorage): DeploymentStore {
  const record = createJsonStorage(game.deploymentKey, storage);

  function read(): DeploymentRecord | null {
    const value = record.read() as DeploymentRecord | null;
    return typeof value?.id === 'string' && value.contract?.missionId === value.missionId
      && typeof value.missionId === 'string' && typeof value.insertionId === 'string'
      && typeof value.loadout?.primary === 'string' && Array.isArray(value.loadout.gadgets)
      ? value : null;
  }

  return {
    read,
    start({ contract, insertionId, loadout, briefing, truth }: DeploymentStart, id: string = globalThis.crypto.randomUUID()) {
      record.write({ id, contract, missionId: contract.missionId, insertionId, loadout, briefing, truth });
    },
    finish(id: string, result: DebriefResult) {
      const deployment = read();
      if (deployment?.id !== id || result.missionId !== deployment!.missionId) {
        throw new Error('Result does not match the current deployment');
      }
      if (!deployment!.result) record.write({ ...deployment, result });
    },
    clear() { record.write(null); },
  };
}

export function settleDeployment(
  profile: SettlementProfile,
  { id, contract, loadout, result }: DeploymentRecord,
): Settlement {
  const previous = profile.settlementReceipt(id);
  if (previous) return { profile: profile.load(), invoice: previous };
  const settlement = settleContract(profile.load(), result!, contract, loadout);
  profile.saveSettlement(settlement.profile, id, settlement.invoice);
  return settlement;
}
