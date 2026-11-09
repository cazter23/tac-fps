import { contractPool } from '../config/contracts.js';
import { operationsPreview, previewLoadout } from '../config/uiPreview.js';
import { createRng } from '../core/math.js';
import { loadMission } from '../mission/loadMission.js';
import { generateContractBoard } from '../progression/contracts.js';
import { createProfile } from '../progression/profile.js';
import { scoreRun } from '../progression/scoring.js';
import { mountHub } from './hub.js';

export function mountPreview(root) {
  const { boardSeed, intelSeed, outcomes } = operationsPreview;
  const missions = Object.fromEntries(contractPool.map(({ missionId }) => [missionId, loadMission(missionId)]));
  mountHub(root, {
    missions,
    profile: createProfile(),
    initialLoadout: previewLoadout,
    outcomes,
    generateBoard: state => generateContractBoard(contractPool, missions, state, createRng(boardSeed + state.career.runs)),
    intelRng: (contract, state) =>
      createRng(intelSeed + state.career.runs * contractPool.length + contractPool.findIndex(offer => offer.id === contract.id)),
    runMission: (mission, { outcome, consumablesUsed }) => {
      const { label, peakAlert, kills, nonLethalTakedowns, ...stats } = outcomes[outcome];
      const objectives = mission.objectives.map(objective => ({
        ...objective, state: outcome === 'success' ? 'complete' : 'failed',
      }));
      return {
        ...scoreRun({ ...stats, missionId: mission.id, outcome, objectives }),
        peakAlert, kills, nonLethalTakedowns, consumablesUsed,
      };
    },
  });
}
