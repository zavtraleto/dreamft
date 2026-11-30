/** One tick of player input. */
export interface InputFrame {
  steer: number; // steer target, -1..1 (+ right)
  back: boolean; // the stick is pulled back (arms a drift)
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
  heading: number; // angle of the car to the road tangent; only the player's stick changes it
  steer: number; // stick this tick, -1..1
  drift: number; // side of the drift: -1 left, 1 right, 0 none
  slip: number; // slip angle: body angle on top of the heading, rad (+ nose right)
  arm: number; // seconds left in which the rear slides after a pull back
  back: number; // 1 if the stick was pulled back last tick
  low: number; // seconds the slip has been below the latch in this drift
  wallHits: number; // count of wall hits so far (render reads a rise as "hit now")
  wallSide: number; // side of the wall the car touches this tick: -1 left, 1 right, 0 none
}

/** Driving numbers (src/data/car.json). */
export interface CarParams {
  vmaxKmh: number; // top speed
  roadRush: number; // track segments passed per second at top speed (the feel of speed)
  accel: number; // m/s^2 at standstill, falls linearly to 0 at top speed
  steerAngleDeg: number; // angle of the car to the road at full stick
  steerTime: number; // seconds, how fast the car turns to the angle the stick asks for
  gripG: number; // lateral acceleration limit, g: caps how fast the heading may change
  driftArmTime: number; // seconds after a pull back in which the stick can spin the body (OR2: 0.66)
  driftSpinDeg: number; // deg/s the slip angle changes at full stick while the rear slides
  driftLatchDeg: number; // slip angle above which the drift holds (OR2: 8.4)
  driftExitTime: number; // seconds below the latch before the drift ends (OR2: 0.2)
  driftMaxDeg: number; // slip angle limit (OR2: 73)
  driftRecoverDeg: number; // deg/s the slip angle falls by itself in a drift (OR2: 0)
  driftGripTime: number; // seconds, how fast grip straightens the body outside a drift
  driftPull: number; // pull into the turn at driftPullDeg of slip, in sticks (1 = full stick)
  driftPullDeg: number; // slip angle at which the pull equals driftPull
  driftSteer: number; // share of the normal stick authority over the line while drifting
  driftSteerTime: number; // seconds, response of the line while drifting
  driftEntryLoss: number; // share of the speed lost on entry
  driftMinKmh: number; // no drift below this speed
  halfWidthM: number; // road half-width, metres
  wallX: number; // car centre stops here, road half-widths
  wallHitLoss: number; // m/s lost per m/s of speed into the wall, once per contact
  wallScrape: number; // m/s^2 lost while the car is pressed to the wall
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
  /** Sideways speed a curve of 1 gives the car toward the outside, share of its speed. */
  curvePush: number;
  sections: TrackSection[];
}
