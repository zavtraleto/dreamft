/** Touch steering numbers (src/data/input.json). */
export interface TouchConfig {
  /** Finger X offset that gives full steer, share of the screen half-width. Also the stick radius. */
  steerSpan: number;
  /** Dead zone around the touch point, share of the X travel. */
  steerDead: number;
  /** Radius of the drawn stick knob, share of the stick radius (look only). */
  stickKnob: number;
  /** Finger travel down within flickTime that counts as a pull back, share of the stick radius. */
  flickDist: number;
  /** Seconds in which the pull back must happen: it is a jerk, not a position. */
  flickTime: number;
  /** The jerk counts only when it went down this many times further than sideways. */
  flickRatio: number;
}

/**
 * Pure model of one-finger steering (no DOM). Coordinates are CSS px relative to the top-left
 * corner of the game area, time in ms. The first finger down becomes the active one and its point
 * becomes the stick centre; moving left / right from it steers. Released = steer 0.
 *
 * A pull back is a quick move down from wherever the finger is, so it works the same with the
 * stick already held to a side.
 */
export interface Touch {
  /** Game area size in CSS px. Call before pointerDown and whenever the area changes. */
  setArea(width: number, height: number): void;
  /** Returns true if this pointer became the active one. */
  pointerDown(id: number, x: number, y: number, t: number): boolean;
  pointerMove(id: number, x: number, y: number, t: number): void;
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
  /** True once after each pull back. */
  takeBack(): boolean;
}

// Recent finger samples kept for the pull-back check.
const SAMPLES = 16;

export function createTouch(cfg: TouchConfig): Touch {
  let width = 0;
  let active: number | null = null;
  let ox = 0;
  let oy = 0;
  let fx = 0;
  let fy = 0;
  const sx = new Float64Array(SAMPLES);
  const sy = new Float64Array(SAMPLES);
  const st = new Float64Array(SAMPLES);
  let head = 0;
  let count = 0;
  let pulled = false; // this jerk was already reported
  let pending = false;

  const push = (x: number, y: number, t: number): void => {
    head = (head + 1) % SAMPLES;
    sx[head] = x;
    sy[head] = y;
    st[head] = t;
    if (count < SAMPLES) count += 1;
  };

  return {
    setArea(w: number): void {
      width = w;
    },
    pointerDown(id: number, x: number, y: number, t: number): boolean {
      if (active !== null) return false;
      active = id;
      ox = x;
      oy = y;
      fx = x;
      fy = y;
      count = 0;
      pulled = false;
      pending = false;
      push(x, y, t);
      return true;
    },
    pointerMove(id: number, x: number, y: number, t: number): void {
      if (id !== active) return;
      fx = x;
      fy = y;
      push(x, y, t);
      // Largest move down against any sample of the last flickTime seconds.
      const since = t - cfg.flickTime * 1000;
      let down = 0;
      let side = 0;
      for (let k = 1; k < count; k++) {
        const i = (head - k + SAMPLES) % SAMPLES;
        if (st[i]! < since) break;
        const dy = y - sy[i]!;
        if (dy > down) {
          down = dy;
          side = Math.abs(x - sx[i]!);
        }
      }
      const need = cfg.flickDist * cfg.steerSpan * (width / 2);
      if (down > need && down > cfg.flickRatio * side) {
        if (!pulled) pending = true;
        pulled = true;
      } else if (down < need / 2) pulled = false;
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
    takeBack(): boolean {
      const was = pending;
      pending = false;
      return was;
    },
  };
}
