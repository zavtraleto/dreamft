/** Touch steering numbers (src/data/input.json). */
export interface TouchConfig {
  /** Finger X offset that gives full steer, share of the screen half-width. Also the stick radius. */
  steerSpan: number;
  /** Dead zone around the touch point, share of the X travel. */
  steerDead: number;
  /** Radius of the drawn stick knob, share of the stick radius (look only). */
  stickKnob: number;
  /** Finger travel down that counts as a pull back, share of the stick radius. */
  backDist: number;
  /** A pull back counts only when the finger went down this many times further than sideways. */
  backRatio: number;
}

/**
 * Pure model of one-finger steering (no DOM). Coordinates are CSS px relative to the top-left
 * corner of the game area. The first finger down becomes the active one and its point becomes the
 * stick centre; moving left / right from it steers. Released = steer 0.
 */
export interface Touch {
  /** Game area size in CSS px. Call before pointerDown and whenever the area changes. */
  setArea(width: number, height: number): void;
  /** Returns true if this pointer became the active one. */
  pointerDown(id: number, x: number, y: number): boolean;
  pointerMove(id: number, x: number, y: number): void;
  pointerUp(id: number): void;
  readonly activeId: number | null;
  /** Stick centre (where the finger went down) and the finger now, for drawing the stick. */
  readonly originX: number;
  readonly originY: number;
  readonly fingerX: number;
  readonly fingerY: number;
  /** Finger travel that gives full steer, CSS px. */
  spanPx(): number;
  /** Steer target now, -1..1 (+ right). */
  steer(): number;
  /** True while the finger is pulled back (down the screen) from the stick centre. */
  back(): boolean;
}

export function createTouch(cfg: TouchConfig): Touch {
  let width = 0;
  let active: number | null = null;
  let ox = 0;
  let oy = 0;
  let fx = 0;
  let fy = 0;
  return {
    setArea(w: number): void {
      width = w;
    },
    pointerDown(id: number, x: number, y: number): boolean {
      if (active !== null) return false;
      active = id;
      ox = x;
      oy = y;
      fx = x;
      fy = y;
      return true;
    },
    pointerMove(id: number, x: number, y: number): void {
      if (id !== active) return;
      fx = x;
      fy = y;
    },
    pointerUp(id: number): void {
      if (id === active) active = null;
    },
    get activeId(): number | null {
      return active;
    },
    get originX(): number {
      return ox;
    },
    get originY(): number {
      return oy;
    },
    get fingerX(): number {
      return fx;
    },
    get fingerY(): number {
      return fy;
    },
    spanPx(): number {
      return cfg.steerSpan * (width / 2);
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
    back(): boolean {
      if (active === null || width <= 0) return false;
      const dy = fy - oy;
      return (
        dy > cfg.backDist * cfg.steerSpan * (width / 2) && dy > cfg.backRatio * Math.abs(fx - ox)
      );
    },
  };
}
