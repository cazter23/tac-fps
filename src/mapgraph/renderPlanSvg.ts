import type { PlanShape, XZ } from '../types/index.ts';

export const planColors: Record<PlanShape['type'], string> = Object.freeze({
  exterior: '#25342d', room: '#343e4b', cover: '#8996a5',
  wall: '#e5eaf1', opening: '#667977', door: '#e5b96a', window: '#8ed4eb',
  'stairs-up': '#c7a9f3', 'stairs-down': '#c7a9f3', insertion: '#77e3ae', extraction: '#f49899',
});

const escapeMap: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
};

const escaped = (value: string): string => String(value).replace(/[&<>"']/g, char => escapeMap[char]!);

export function renderPlanSvg(shapes: PlanShape[], title = 'Floor plan'): string {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  const include = (x: number, z: number): void => {
    minX = Math.min(minX, x);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxZ = Math.max(maxZ, z);
  };
  const elements = shapes.map(shape => {
    const color = planColors[shape.type];
    if ('footprint' in shape && shape.footprint) {
      const bounds = shape.footprint;
      include(bounds.minX, bounds.minZ);
      include(bounds.maxX, bounds.maxZ);
      return `<rect x="${bounds.minX}" y="${bounds.minZ}" width="${bounds.maxX - bounds.minX}" height="${bounds.maxZ - bounds.minZ}" fill="${color}"/>`;
    }
    if ('position' in shape && shape.position) {
      const { x, z } = shape.position;
      include(x, z);
      if (shape.type === 'insertion') return `<circle cx="${x}" cy="${z}" r=".55" fill="${color}"/>`;
      return `<rect x="${x - .5}" y="${z - .5}" width="1" height="1" fill="${color}"/>`;
    }
    const { from, to } = shape as Extract<PlanShape, { from: XZ; to: XZ }>;
    include(from.x, from.z);
    include(to.x, to.z);
    const line = `<line x1="${from.x}" y1="${from.z}" x2="${to.x}" y2="${to.z}" stroke="${color}" stroke-width=".16"/>`;
    if (shape.type === 'stairs-up' || shape.type === 'stairs-down') {
      return `<g>${line}<circle cx="${from.x}" cy="${from.z}" r=".45" fill="${color}"/></g>`;
    }
    return line;
  });
  const viewBox = elements.length ? [minX - 1, minZ - 1, maxX - minX + 2, maxZ - minZ + 2].join(' ') : '0 0 1 1';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${escaped(title)}"><title>${escaped(title)}</title>${elements.join('')}</svg>`;
}
