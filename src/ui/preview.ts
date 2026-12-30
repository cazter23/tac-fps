import { contractPool, operationsSeeds } from '../config/contracts.ts';
import { intelPackages } from '../config/intel.ts';
import { operationsPreview, previewLoadout } from '../config/uiPreview.ts';
import { createRng } from '../core/math.ts';
import { loadMission } from '../mission/loadMission.ts';
import { generateContractBoard } from '../progression/contracts.ts';
import { createProfile } from '../progression/profile.ts';
import { scoreRun } from '../progression/scoring.ts';
import type { MissionData, ObjectiveState } from '../types/index.ts';
import { mountHub } from './hub.ts';

export function mountPreview(root: HTMLElement): void {
  const { boardSeed, intelSeed } = operationsSeeds;
  const { outcomes, profileKey } = operationsPreview;
  const intelKinds = Object.keys(intelPackages);
  const missions: Record<string, MissionData> = Object.fromEntries(
    contractPool.map(({ missionId }): [string, MissionData] => [missionId, loadMission(missionId)]),
  );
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
        ...objective,
        state: (outcome === 'success' ? 'complete' : 'failed') as ObjectiveState,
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
