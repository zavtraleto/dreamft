import { DT, G } from './constants';
import type { CarParams, CarState, InputFrame, Track } from './types';

const DEG = Math.PI / 180;
const KMH = 1 / 3.6;

export function createCar(): CarState {
  return {
    tick: 0,
    s: 0,
    n: 0,
    speed: 0,
    heading: 0,
    steer: 0,
    drift: 0,
    slip: 0,
    arm: 0,
    back: 0,
    counter: 0,
    wallHits: 0,
    wallSide: 0,
  };
}

export function copyCar(src: CarState, dst: CarState): void {
  dst.tick = src.tick;
  dst.s = src.s;
  dst.n = src.n;
  dst.speed = src.speed;
  dst.heading = src.heading;
  dst.steer = src.steer;
  dst.drift = src.drift;
  dst.slip = src.slip;
  dst.arm = src.arm;
  dst.back = src.back;
  dst.counter = src.counter;
  dst.wallHits = src.wallHits;
  dst.wallSide = src.wallSide;
}

/** Curve of the road at segment position z (segments, any real number), linear between segments. */
export function curveAt(track: Track, z: number): number {
  const segs = track.segments;
  const len = segs.length;
  const f = Math.floor(z);
  const i = ((f % len) + len) % len;
  const a = segs[i]!.curve;
  const b = segs[(i + 1) % len]!.curve;
  return a + (b - a) * (z - f);
}

/**
 * One tick of driving. Auto-gas: the car always accelerates toward top speed.
 *
 * The stick sets the angle of the car to the road: full stick = steerAngleDeg, centre = along the
 * road. The car turns to that angle quickly (steerTime), but never faster than its grip allows
 * (gripG), so a slow stick gives a slow turn and a flick gives a sharp one. Only the player turns
 * the car: a curve does not rotate it, it carries it sideways toward the outside (curvePush).
 *
 * Drift: a pull back arms it for driftArmTime, the first steer to a side starts it to that side.
 * In a drift the car pulls into the turn by itself (driftPull, on top of the stick), answers the
 * stick slower, its body swings out (slip) and it does not accelerate. Counter-steer ends it; a
 * pull back with the stick to the other side flips it without an exit.
 *
 * segmentM = metres per track segment, curvePush = sideways speed at curve 1, share of the speed.
 */
export function step(
  car: CarState,
  input: InputFrame,
  track: Track,
  p: CarParams,
  segmentM: number,
  curvePush: number,
): void {
  car.tick += 1;
  car.steer = input.steer > 1 ? 1 : input.steer < -1 ? -1 : input.steer;

  // Drift entry and flip.
  const driftMin = p.driftMinKmh * KMH;
  if (input.back && car.back === 0) car.arm = p.driftArmTime;
  car.back = input.back ? 1 : 0;
  if (car.arm > 0) {
    const to = car.steer > p.driftStartSteer ? 1 : car.steer < -p.driftStartSteer ? -1 : 0;
    if (to !== 0 && to !== car.drift && car.speed >= driftMin) {
      // The entry is where a drift costs speed; a flip from drift to drift is free.
      if (car.drift === 0) car.speed *= 1 - p.driftEntryLoss;
      car.drift = to;
      car.arm = 0;
      car.counter = 0;
    } else car.arm -= DT;
  }
  // Drift exit: counter-steer held for a moment, or the car got too slow.
  if (car.drift !== 0) {
    if (car.steer * car.drift < -p.driftExitSteer) {
      car.counter += DT;
      if (car.counter >= p.driftExitTime) car.drift = 0;
    } else car.counter = 0;
    if (car.speed < driftMin) car.drift = 0;
  }
  const drift = car.drift;

  // Auto-gas. A sliding car does not accelerate.
  const vmax = p.vmaxKmh * KMH;
  if (drift === 0 && car.speed < vmax) {
    car.speed += p.accel * (1 - car.speed / vmax) * DT;
    if (car.speed > vmax) car.speed = vmax;
  }
  const v = car.speed;

  // Heading follows the stick; the grip limit on the turn rate is the weight of the car.
  const time = drift !== 0 ? p.driftSteerTime : p.steerTime;
  const diff = (car.steer + drift * p.driftPull) * p.steerAngleDeg * DEG - car.heading;
  let turn = time > DT ? (diff / time) * DT : diff;
  const maxTurn = v > 1 ? ((p.gripG * G) / v) * DT : Infinity;
  if (turn > maxTurn) turn = maxTurn;
  else if (turn < -maxTurn) turn = -maxTurn;
  car.heading += turn;

  // Body angle on top of the heading: out in a drift (more with the stick into it), back to 0 after.
  const slipTarget = drift * p.driftAngleDeg * DEG * (1 + p.driftAngleSteer * car.steer * drift);
  const slipDiff = slipTarget - car.slip;
  car.slip += p.driftSwingTime > DT ? (slipDiff / p.driftSwingTime) * DT : slipDiff;

  const along = v * Math.cos(car.heading);
  const lateral = v * Math.sin(car.heading) - along * curveAt(track, car.s / segmentM) * curvePush;
  car.s += along * DT;
  car.n += lateral * DT;

  // Wall: the car never leaves the road, the mistake costs speed and ends the drift.
  const limit = p.wallX * p.halfWidthM;
  const side = car.n > limit ? 1 : car.n < -limit ? -1 : 0;
  if (side !== 0) {
    car.n = side * limit;
    car.drift = 0;
    const floor = p.wallFloorKmh * KMH;
    let speed = car.speed;
    // The hit is paid once, on contact; after that only the scrape.
    if (car.wallSide !== side) {
      car.wallHits += 1;
      speed -= p.wallHitLoss * lateral * side;
    }
    speed -= p.wallScrape * DT;
    if (speed < floor) speed = floor < car.speed ? floor : car.speed;
    car.speed = speed;
  }
  car.wallSide = side;
}
