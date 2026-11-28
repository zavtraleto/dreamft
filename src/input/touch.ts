/** Touch steering numbers (src/data/input.json). */
export interface TouchConfig {
  /** Finger X offset that gives full steer, share of the screen half-width. */
  steerSpan: number;
  /** Dead zone around the touch point, share of the X travel. */
  steerDead: number;
}

/**
 * Pure model of one-finger steering (no DOM). Coordinates are CSS px relative to the top-left
 * corner of the game area. The first finger down becomes the active one and its point becomes the
 * wheel centre; moving left / right from it steers. Released = steer 0.
 */
export interface Touch {
  /** Game area size in CSS px. Call before pointerDown and whenever the area changes. */
  setArea(width: number, height: number): void;
  /** Returns true if this pointer became the active one. */
  pointerDown(id: number, x: number, y: number): boolean;
  pointerMove(id: number, x: number, y: number): void;
  pointerUp(id: number): void;
  readonly activeId: number | null;
  /** Steer target now, -1..1 (+ right). */
  steer(): number;
}

export function createTouch(cfg: TouchConfig): Touch {
  let width = 0;
  let active: number | null = null;
  let ox = 0;
  let fx = 0;
  return {
    setArea(w: number): void {
      width = w;
    },
    pointerDown(id: number, x: number): boolean {
      if (active !== null) return false;
      active = id;
      ox = x;
      fx = x;
      return true;
    },
    pointerMove(id: number, x: number): void {
      if (id === active) fx = x;
    },
    pointerUp(id: number): void {
      if (id === active) active = null;
    },
    get activeId(): number | null {
      return active;
    },
    steer(): number {
      if (active === null || width <= 0) return 0;
      const u = (fx - ox) / (cfg.steerSpan * (width / 2));
      const c = u > 1 ? 1 : u < -1 ? -1 : u;
      const m = Math.abs(c);
      if (m <= cfg.steerDead) return 0;
      const s = (m - cfg.steerDead) / (1 - cfg.steerDead);
      return c < 0 ? -s : s;
    },
  };
}
