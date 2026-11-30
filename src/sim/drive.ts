import { DT, G } from './constants';
import type { CarParams, CarState, InputFrame, Track } from './types';

const DEG = Math.PI / 180;
const KMH = 1 / 3.6;

export function createCar(): CarState {
  return { tick: 0, s: 0, n: 0, speed: 0, heading: 0, steer: 0, wallHits: 0, wallSide: 0 };
}

export function copyCar(src: CarState, dst: CarState): void {
  dst.tick = src.tick;
  dst.s = src.s;
  dst.n = src.n;
  dst.speed = src.speed;
  dst.heading = src.heading;
  dst.steer = src.steer;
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

  // Auto-gas.
  const vmax = p.vmaxKmh * KMH;
  if (car.speed < vmax) {
    car.speed += p.accel * (1 - car.speed / vmax) * DT;
    if (car.speed > vmax) car.speed = vmax;
  }
  const v = car.speed;

  // Heading follows the stick; the grip limit on the turn rate is the weight of the car.
  const diff = car.steer * p.steerAngleDeg * DEG - car.heading;
  let turn = p.steerTime > DT ? (diff / p.steerTime) * DT : diff;
  const maxTurn = v > 1 ? ((p.gripG * G) / v) * DT : Infinity;
  if (turn > maxTurn) turn = maxTurn;
  else if (turn < -maxTurn) turn = -maxTurn;
  car.heading += turn;

  const along = v * Math.cos(car.heading);
  const lateral = v * Math.sin(car.heading) - along * curveAt(track, car.s / segmentM) * curvePush;
  car.s += along * DT;
  car.n += lateral * DT;

  // Wall: the car never leaves the road, the mistake costs speed.
  const limit = p.wallX * p.halfWidthM;
  const side = car.n > limit ? 1 : car.n < -limit ? -1 : 0;
  if (side !== 0) {
    car.n = side * limit;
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
