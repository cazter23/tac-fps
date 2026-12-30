export interface FixedStepConfig {
  step: number;
  maxFrameSeconds: number;
}

export interface FixedStepLoop {
  step: number;
  advance(frameSeconds: number, tick: (dt: number) => void): number;
}

// Fixed-timestep accumulator. Pure: no DOM, no clock of its own — the caller passes real
// frame time in. Logic ticks at a fixed `step`; the returned alpha (0..1) is how far the
// render is between the last tick and the next, for interpolation.
export function createFixedStep({ step, maxFrameSeconds }: FixedStepConfig): FixedStepLoop {
  let accumulator = 0;
  return {
    step,
    advance(frameSeconds: number, tick: (dt: number) => void): number {
      accumulator += Math.min(Math.max(frameSeconds, 0), maxFrameSeconds);
      while (accumulator >= step) {
        tick(step);
        accumulator -= step;
      }
      return accumulator / step;
    },
  };
}
