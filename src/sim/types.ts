/** One tick of player input. */
export interface InputFrame {
  steer: number; // steer target, -1..1 (+ right)
}

/**
 * Whole sim state: flat data, SI units. Angles in radians, + right.
 * The same inputs from the same state always give the same run.
 */
export interface CarState {
  tick: number;
  s: number; // distance along the track, metres (grows without wrapping)
  n: number; // lateral offset from the road centre, metres (+ right)
  speed: number; // m/s
  heading: number; // body and velocity direction relative to the road tangent
  steer: number; // steer after smoothing, -1..1
  wallHits: number; // count of wall hits so far (render reads a rise as "hit now")
  wallSide: number; // side of the wall the car touches this tick: -1 left, 1 right, 0 none
}

/** Driving numbers (src/data/car.json). */
export interface CarParams {
  vmaxKmh: number; // top speed
  accel: number; // m/s^2 at standstill, falls linearly to 0 at top speed
  steerInTime: number; // seconds for steer 0 -> 1 away from zero
  steerOutTime: number; // seconds for steer 1 -> 0 toward zero
  gripG: number; // lateral acceleration at full steer, g
  wheelBase: number; // metres
  wheelMaxDeg: number; // wheel angle at full steer (limits the turn at low speed)
  headMaxDeg: number; // heading limit from the road direction
  roadAlign: number; // 1/s, heading pulled toward the road direction (0 = off)
  halfWidthM: number; // road half-width, metres
  wallX: number; // car centre stops here, road half-widths
  wallHitLoss: number; // m/s lost per m/s of speed into the wall
  wallScrape: number; // m/s^2 lost while the car slides along the wall
  wallBounceDeg: number; // heading away from the wall right after a hit
  wallFloorKmh: number; // the wall never slows the car below this
}

export interface Segment {
  curve: number;
  /** Road height at the END of the segment, segment lengths (visual only). Absent = 0. */
  y?: number;
}

export interface Track {
  segments: Segment[];
}

/** One road piece, javascript-racer addRoad style. Lengths in segments, curve in curve units (+ right). */
export interface TrackSection {
  enter: number;
  hold: number;
  leave: number;
  curve: number;
  hill?: number; // height change over the whole section, segment lengths (+ up)
}

export interface TrackDef {
  /** Radians the road turns per segment at curve 1. */
  roadTurn: number;
  sections: TrackSection[];
}
