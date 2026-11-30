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
    low: 0,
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
  dst.low = src.low;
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
 * Drift, after the game layer of OutRun 2 (docs/research/or2-model.md). The drift is the slip
 * angle of the body, a state the player moves with the stick:
 * - a pull back opens a window (driftArmTime) in which the rear lets go: the stick spins the body;
 * - once the slip passes driftLatchDeg the drift holds for as long as the slip stays above it;
 * - in a drift the stick spins the body (into the slide = more angle, counter-steer = less) and a
 *   centred stick keeps the angle; the car pulls into the turn in proportion to the angle;
 * - counter-steer through zero swings the car to the other side: the drift goes on if the slip
 *   passes the latch again within driftExitTime, otherwise it ends;
 * - a sliding car does not accelerate; the drift itself costs no speed.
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

  // A pull back opens the window in which the rear lets go.
  const fastEnough = car.speed >= p.driftMinKmh * KMH;
  if (input.back && car.back === 0 && fastEnough) car.arm = p.driftArmTime;
  car.back = input.back ? 1 : 0;

  // Slip angle: the stick spins the body while the rear slides, grip pulls it straight otherwise.
  if (car.drift !== 0 || car.arm > 0) {
    let slip = car.slip + car.steer * p.driftSpinDeg * DEG * DT;
    const back = p.driftRecoverDeg * DEG * DT;
    slip = slip > back ? slip - back : slip < -back ? slip + back : 0;
    const max = p.driftMaxDeg * DEG;
    car.slip = slip > max ? max : slip < -max ? -max : slip;
  } else car.slip -= p.driftGripTime > DT ? (car.slip / p.driftGripTime) * DT : car.slip;
  if (car.arm > 0) car.arm -= DT;

  // The drift holds while the slip is above the latch, and a moment longer: time to swing over.
  const latch = p.driftLatchDeg * DEG;
  if (car.slip >= latch || car.slip <= -latch) {
    // The entry is where a drift costs speed; swinging from side to side is free.
    if (car.drift === 0) car.speed *= 1 - p.driftEntryLoss;
    car.drift = car.slip > 0 ? 1 : -1;
    car.low = 0;
  } else if (car.drift !== 0) {
    car.low += DT;
    if (car.low >= p.driftExitTime) car.drift = 0;
  }
  if (!fastEnough) {
    car.drift = 0;
    car.arm = 0;
  }
  const drifting = car.drift !== 0;

  // Auto-gas. A sliding car does not accelerate.
  const vmax = p.vmaxKmh * KMH;
  if (!drifting && car.speed < vmax) {
    car.speed += p.accel * (1 - car.speed / vmax) * DT;
    if (car.speed > vmax) car.speed = vmax;
  }
  const v = car.speed;

  // Heading follows the stick, plus the pull of the angled body into the turn. The grip limit on
  // the turn rate is the weight of the car.
  const time = drifting ? p.driftSteerTime : p.steerTime;
  const stick = drifting ? car.steer * p.driftSteer : car.steer;
  const pull = (p.driftPull * car.slip) / (p.driftPullDeg * DEG);
  const diff = (stick + pull) * p.steerAngleDeg * DEG - car.heading;
  let turn = time > DT ? (diff / time) * DT : diff;
  const maxTurn = v > 1 ? ((p.gripG * G) / v) * DT : Infinity;
  if (turn > maxTurn) turn = maxTurn;
  else if (turn < -maxTurn) turn = -maxTurn;
  car.heading += turn;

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
    car.arm = 0;
    car.slip = 0;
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
