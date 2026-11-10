import { progression } from './progression.js';

// Bounds are [left, top, width, height] as percentages of the 16:9 art.
const placeholderBounds = {
  laptop: [39, 46, 17, 22],
  locker: [7, 16, 22, 63],
  map: [32, 11, 28, 31],
  phone: [56, 56, 8, 8],
  corkboard: [64, 14, 18, 25],
  safe: [79, 71, 16, 23],
};

export const desk = {
  stageThresholds: { ...progression.reputation.tierThresholds },
  transitionMs: 140,
  hotspots: {
    1: { ...placeholderBounds },
    2: { ...placeholderBounds },
    3: { ...placeholderBounds },
  },
  destinations: {
    laptop: 'Contract board',
    locker: 'Armory',
    map: 'Faction map',
    phone: 'Handler notes',
    corkboard: 'Career',
    safe: 'Finances',
  },
  controller: { confirm: 0, up: 12, down: 13, left: 14, right: 15 },
  factions: { government: 'Government', corporate: 'Corporate', underworld: 'Underworld' },
  outcomes: { success: 'Fulfilled', failed: 'Failed' },
  runStyles: { ghost: 'Ghost', loud: 'Loud', quiet: 'Quiet', unknown: 'Unclassified' },
  headlines: {
    success: 'Field report confirms completion of operation {mission}.',
    failed: 'Operation {mission} ends without a confirmed result.',
  },
  handler: {
    tier: 'Tier {tier} contracts are open. Read the terms before accepting.',
    success: 'Client signed off. Your invoice is in the safe.',
    failed: 'File the report. Check your stock before the next job.',
    trust: '{faction} is asking about your availability.',
    welcome: 'The board is live. Pick a job you can finish.',
  },
  headlineCount: 5,
  invoiceCount: 5,
  noteCount: 2,
};
