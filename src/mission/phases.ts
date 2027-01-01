import type { EventBus, FailureReason, MissionOutcome, MissionPhase } from '../types/index.ts';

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
  fail(reason: FailureReason): boolean;
  handleDeath(payload: { kind: string }): boolean;
}

interface PhaseChangeDetails {
  outcome?: MissionOutcome;
  reason?: FailureReason;
}

export function createPhases(events: EventBus, { skipRecon = false }: PhaseOptions = {}): PhaseMachine {
  let phase: MissionPhase = 'briefing';

  function move(to: MissionPhase, details?: PhaseChangeDetails): boolean {
    const from = phase;
    phase = to;
    events.emit('phase-changed', { from, to, ...details });
    return true;
  }

  function fail(reason: FailureReason): boolean {
    if (phase === 'debrief') return false;
    return move('debrief', { outcome: 'failed', reason });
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
    fail,
    handleDeath({ kind }: { kind: string }) {
      if (kind !== 'player' && kind !== 'hostage') return false;
      return fail(kind === 'player' ? 'player-dead' : 'hostage-dead');
    },
  };
}
