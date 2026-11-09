import { missions } from '../config/missions/index.js';
import { previewLoadout, previewRunStats } from '../config/uiPreview.js';
import { loadMission } from '../mission/loadMission.js';
import { createProfile } from '../progression/profile.js';
import { scoreRun } from '../progression/scoring.js';
import { mountHub } from './hub.js';

export function mountPreview(root) {
  mountHub(root, {
    missions: Object.keys(missions).map(loadMission),
    profile: createProfile(),
    initialLoadout: previewLoadout,
    runMission: mission => scoreRun({
      ...previewRunStats,
      missionId: mission.id,
      objectives: mission.objectives.map(objective => ({ ...objective, state: 'complete' })),
    }),
  });
}
