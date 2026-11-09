// Mission registry: id -> Mission data (CONTRACTS.md → "Mission").
// Each mission lives in its own file here (e.g. ./rescue-01.js) and is added to this map.
import { grayboxDev } from './graybox-dev.js';

export const missions = {
  [grayboxDev.id]: grayboxDev,
};
