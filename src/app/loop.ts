import { DT } from '../sim/constants';
import { copyCar } from '../sim/drive';
import type { CarState } from '../sim/types';

/** Hard cap on sim steps per advance() call (spiral-of-death guard). 8 ticks = 66.7 ms. */
const MAX_STEPS_PER_FRAME = 8;
// Absorbs float error so that e.g. 1/60 s frames give exactly 2 ticks forever.
const TICK_EPS = 1e-6;

export interface Loop {
  /** State before the last tick and after it; the picture interpolates between them by alpha. */
  readonly prev: CarState;
  readonly curr: CarState;
  readonly alpha: number;
  advance(frameSeconds: number): void;
  stepTicks(n: number): void;
}

/** Fixed-step loop: `tick` advances the state in place by DT. */
export function createLoop(initial: CarState, tick: (car: CarState) => void): Loop {
  const prev = { ...initial };
  const curr = { ...initial };
  let acc = 0;
  const one = (): void => {
    copyCar(curr, prev);
    tick(curr);
  };
  const loop = {
    prev,
    curr,
    alpha: 0,
    advance(frameSeconds: number): void {
      const f = Number.isFinite(frameSeconds) && frameSeconds > 0 ? frameSeconds : 0;
      acc += f / DT;
      let ran = 0;
      while (acc >= 1 - TICK_EPS && ran < MAX_STEPS_PER_FRAME) {
        one();
        acc -= 1;
        ran++;
      }
      if (acc >= 1 - TICK_EPS) acc = 0;
      loop.alpha = acc > 0 ? acc : 0;
    },
    stepTicks(n: number): void {
      for (let i = 0; i < n; i++) one();
    },
  };
  return loop;
}
