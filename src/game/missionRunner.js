// Drives one mission through its phases: recon → op → extraction → debrief.
// Stub until M5; the phase list is the intended order.
export const PHASES = ['briefing', 'recon', 'insertion', 'op', 'extraction', 'debrief'];

export function createMissionRunner(g, mission) {
  return {
    mission,
    phase: null,
    update(_g, _dt) {},
  };
}
