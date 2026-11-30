import type { CarState } from '../sim/types';
import type { FrameSummary } from '../ui/frameStats';

export interface GameParams {
  seed: number; // roadside layout seed
  hud: boolean; // ?hud=1: frame times overlay
  frames: number | null; // ?frames=N: stop after N rendered frames (automation)
}

export interface RendererStats {
  calls: number;
  triangles: number;
  instances: number; // SpriteBatch instances drawn
  dropped: number; // SpriteBatch instances dropped in the last frame (capacity overflow)
}

/** Live tuning registry (src/dev): paths like 'car.accel', 'camera.fovDeg'. */
export interface TunablesDebug {
  get(path: string): number | string | undefined;
  /** Clamps to the range in src/data/tunables.json; throws on an unknown path. */
  set(path: string, value: number | string): number | string;
  /** Only values that differ from src/data defaults. */
  diff(): Record<string, number | string>;
}

/** window.__game: what browser checks read and drive. */
export interface GameDebug {
  frames: number;
  done: boolean;
  errors: string[];
  params: GameParams;
  rendererInfo: () => RendererStats;
  frameStats: () => FrameSummary; // ms over the recent live frames
  state: () => CarState;
  stepTicks: (n: number) => void;
  /** Steer override for checks without a finger; null gives control back to touch and keys. */
  setSteer: (steer: number | null) => void;
  /** Pull-back override for checks without a finger. */
  setBack: (on: boolean) => void;
  tunables: TunablesDebug;
}

declare global {
  interface Window {
    __game: GameDebug;
  }
}

export function parseParams(search: string): GameParams {
  const q = new URLSearchParams(search);
  const seed = Number(q.get('seed') ?? '1');
  const frames = Number(q.get('frames') ?? 'x');
  return {
    seed: Number.isFinite(seed) ? seed : 1,
    hud: q.get('hud') === '1',
    frames: Number.isFinite(frames) && frames >= 0 ? Math.floor(frames) : null,
  };
}

export function installErrorCollectors(errors: string[]): void {
  window.addEventListener('error', (e) => {
    errors.push(`error: ${e.message}`);
  });
  window.addEventListener('unhandledrejection', (e) => {
    errors.push(`unhandledrejection: ${String(e.reason)}`);
  });
}
