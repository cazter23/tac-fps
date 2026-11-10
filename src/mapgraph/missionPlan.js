// The briefing's floor plan for a mission whose map is a MapGraph. PURE LOGIC (returns SVG
// markup as a string); ui/briefing.js puts it on the page.
//
//   missionPlan(mission, maps) -> null when the mission's map is not a room graph, else
//     { floors: [{ floor, label }]   ground floor first, then upper floors, then basements
//       svg(floor) -> standalone SVG markup of that floor, with the mission's insertion and
//                     extraction markers on the floor they are on }
import { derivePlan } from './derive.js';
import { renderPlanSvg } from './renderPlanSvg.js';

export function floorLabel(floor, floors) {
  if (floor === 0) return 'Ground floor';
  const below = floors.filter(entry => entry < 0).length;
  if (floor < 0) return below > 1 ? `Basement ${-floor}` : 'Basement';
  return `Floor ${floor}`;
}

export function missionPlan(mission, maps) {
  const map = Object.hasOwn(maps, mission.mapId) ? maps[mission.mapId] : null;
  if (!Array.isArray(map?.rooms) || !Array.isArray(map?.floors)) return null;
  const indices = map.floors.map(entry => entry.floor);
  const order = floor => (floor === 0 ? 0 : floor > 0 ? floor : 1000 - floor);
  const floors = [...indices].sort((a, b) => order(a) - order(b))
    .map(floor => ({ floor, label: floorLabel(floor, indices) }));
  return {
    floors,
    svg(floor) {
      const { label } = floors.find(entry => entry.floor === floor) ?? floors[0];
      return renderPlanSvg(derivePlan(map, floor, mission), `${map.name} · ${label}`);
    },
  };
}
