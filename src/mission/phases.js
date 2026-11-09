const nextPhase = {
  briefing: 'recon',
  recon: 'insertion',
  insertion: 'op',
  op: 'extraction',
  extraction: 'debrief',
};

export function createPhases(events, { skipRecon = false } = {}) {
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
      const next = skipRecon && phase === 'briefing' ? 'insertion' : nextPhase[phase];
      if (phase === 'debrief' || to !== next) return false;
      return move(to, to === 'debrief' ? { outcome: 'success' } : undefined);
    },
    handleDeath({ kind }) {
      if (phase === 'debrief' || (kind !== 'player' && kind !== 'hostage')) return false;
      const reason = kind === 'player' ? 'player-dead' : 'hostage-dead';
      return move('debrief', { outcome: 'failed', reason });
    },
  };
}
