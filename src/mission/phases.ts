import type { DeathReason, EventBus, MissionOutcome, MissionPhase } from '../types/index.ts';

const nextPhase: Partial<Record<MissionPhase, MissionPhase>> = {
  briefing: 'recon',
  recon: 'insertion',
  insertion: 'op',
  op: 'extraction',
  extraction: 'debrief',
};

export interface PhaseOptions {
  skipRecon?: boolean;
}

export interface PhaseMachine {
  readonly phase: MissionPhase;
  transition(to: MissionPhase): boolean;
  handleDeath(payload: { kind: string }): boolean;
}

interface PhaseChangeDetails {
  outcome?: MissionOutcome;
  reason?: DeathReason;
}

export function createPhases(events: EventBus, { skipRecon = false }: PhaseOptions = {}): PhaseMachine {
  let phase: MissionPhase = 'briefing';

  function move(to: MissionPhase, details?: PhaseChangeDetails): boolean {
    const from = phase;
    phase = to;
    events.emit('phase-changed', { from, to, ...details });
    return true;
  }

  return {
    get phase() {
      return phase;
    },
    transition(to: MissionPhase) {
      const next = skipRecon && phase === 'briefing' ? 'insertion' : nextPhase[phase];
      if (phase === 'debrief' || to !== next) return false;
      return move(to, to === 'debrief' ? { outcome: 'success' } : undefined);
    },
    handleDeath({ kind }: { kind: string }) {
      if (phase === 'debrief' || (kind !== 'player' && kind !== 'hostage')) return false;
      const reason: DeathReason = kind === 'player' ? 'player-dead' : 'hostage-dead';
      return move('debrief', { outcome: 'failed', reason });
    },
  };
}
