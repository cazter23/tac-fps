import type { MissionData } from '../../types/index.ts';
import rescue from './rescue-01.ts';
import intel from './intel-01.ts';
import hvt from './hvt-01.ts';
import { grayboxDev } from './graybox-dev.ts';
import { contractMissions } from './contracts.ts';

// Register mission data here. The loader and hub work with every registered mission.
export const missions: Record<string, MissionData> = Object.fromEntries(
  [rescue, intel, hvt, grayboxDev, ...contractMissions].map(
    (mission): [string, MissionData] => [mission.id, mission],
  ),
);
