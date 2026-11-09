import { contractPool, operationsSeeds } from '../config/contracts.js';
import { intelPackages } from '../config/intel.js';
import { operationsPreview, previewLoadout } from '../config/uiPreview.js';
import { createRng } from '../core/math.js';
import { loadMission } from '../mission/loadMission.js';
import { generateContractBoard } from '../progression/contracts.js';
import { createProfile } from '../progression/profile.js';
import { scoreRun } from '../progression/scoring.js';
import { mountHub } from './hub.js';

export function mountPreview(root) {
  const { boardSeed, intelSeed } = operationsSeeds;
  const { outcomes, profileKey } = operationsPreview;
  const intelKinds = Object.keys(intelPackages);
  const missions = Object.fromEntries(contractPool.map(({ missionId }) => [missionId, loadMission(missionId)]));
  mountHub(root, {
    missions,
    profile: createProfile(undefined, profileKey),
    initialLoadout: previewLoadout,
    outcomes,
    generateBoard: state => generateContractBoard(contractPool, missions, state, createRng(boardSeed + state.career.runs)),
    intelRng: (contract, state, kind) => {
      const offerIndex = contractPool.findIndex(offer => offer.id === contract.id);
      const slot = state.career.runs * contractPool.length + offerIndex;
      return createRng(intelSeed + slot * intelKinds.length + intelKinds.indexOf(kind));
    },
    runMission: (mission, { outcome, consumablesUsed }) => {
      const { label, peakAlert, ...stats } = outcomes[outcome];
      const objectives = mission.objectives.map(objective => ({
        ...objective, state: outcome === 'success' ? 'complete' : 'failed',
      }));
      return {
        ...scoreRun({
          ...stats, missionId: mission.id, outcome, objectives, peakAlert,
          ghost: peakAlert !== 'alarm', strictGhost: peakAlert === 'unaware',
        }),
        consumablesUsed,
      };
    },
  });
}
