import rescue from './rescue-01.js';
import intel from './intel-01.js';
import hvt from './hvt-01.js';
import { contractMissions } from './contracts.js';

// Register mission data here. The loader and hub work with every registered mission.
export const missions = Object.fromEntries([rescue, intel, hvt, ...contractMissions].map(mission => [mission.id, mission]));
