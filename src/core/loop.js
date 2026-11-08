// Fixed-timestep accumulator. Pure: no DOM, no clock of its own — the caller passes real
// frame time in. Logic ticks at a fixed `step`; the returned alpha (0..1) is how far the
// render is between the last tick and the next, for interpolation.
export function createFixedStep({ step, maxFrameSeconds }) {
  let accumulator = 0;
  return {
    step,
    advance(frameSeconds, tick) {
      accumulator += Math.min(Math.max(frameSeconds, 0), maxFrameSeconds);
      while (accumulator >= step) {
        tick(step);
        accumulator -= step;
      }
      return accumulator / step;
    },
  };
}
