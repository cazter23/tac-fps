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
};
