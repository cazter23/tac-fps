import { progression } from '../config/progression.js';
import { purchaseUnlock } from './unlocks.js';

export function unlockPerk(state, id) {
  return purchaseUnlock(state, id, progression.perks, 'unlockedPerks');
}

export function hasPerk(state, id) {
  return state.unlockedPerks.includes(id);
}
