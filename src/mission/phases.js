const nextPhase = {
  briefing: 'recon',
  recon: 'insertion',
  insertion: 'op',
  op: 'extraction',
  extraction: 'debrief',
};

export function createPhases(events) {
  let phase = 'briefing';

  function move(to, details) {
    const from = phase;
    phase = to;
    events.emit('phase-changed', { from, to, ...details });
    return true;
  }

  return {
    get phase() {
      return phase;
    },
    transition(to) {
      if (phase === 'debrief' || to !== nextPhase[phase]) return false;
      return move(to, to === 'debrief' ? { outcome: 'success' } : undefined);
    },
    handleDeath({ kind }) {
      if (phase === 'debrief' || (kind !== 'player' && kind !== 'hostage')) return false;
      const reason = kind === 'player' ? 'player-dead' : 'hostage-dead';
      return move('debrief', { outcome: 'failed', reason });
    },
  };
}
