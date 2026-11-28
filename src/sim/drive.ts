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
 * Steering asks for lateral acceleration: full steer = gripG. The car turns at that rate, the
 * road turns under it at its own rate, and the difference moves the car across the road. Nothing
 * steers for the player unless roadAlign > 0.
 *
 * segmentM = metres per track segment, roadTurn = radians the road turns per segment at curve 1.
 */
export function step(
  car: CarState,
  input: InputFrame,
  track: Track,
  p: CarParams,
  segmentM: number,
  roadTurn: number,
): void {
  car.tick += 1;

  // Steer follows the finger with a short lag: faster back to centre than away from it.
  const target = input.steer > 1 ? 1 : input.steer < -1 ? -1 : input.steer;
  const away = Math.abs(target) > Math.abs(car.steer) && target * car.steer >= 0;
  const time = away ? p.steerInTime : p.steerOutTime;
  const maxStep = time > 0 ? DT / time : 2;
  const ds = target - car.steer;
  car.steer += ds > maxStep ? maxStep : ds < -maxStep ? -maxStep : ds;

  // Auto-gas.
  const vmax = p.vmaxKmh * KMH;
  if (car.speed < vmax) {
    car.speed += p.accel * (1 - car.speed / vmax) * DT;
    if (car.speed > vmax) car.speed = vmax;
  }
  const v = car.speed;

  // Turn rate: grip limit at speed, wheel-angle limit when slow.
  const byGrip = v > 0.1 ? (p.gripG * G) / v : Infinity;
  const byWheel = (v / p.wheelBase) * Math.tan(p.wheelMaxDeg * DEG);
  const carTurn = car.steer * (byGrip < byWheel ? byGrip : byWheel);

  // The road turns under the car.
  const along = v * Math.cos(car.heading);
  const roadTurnRate = (along / segmentM) * curveAt(track, car.s / segmentM) * roadTurn;

  car.heading += (carTurn - roadTurnRate - p.roadAlign * car.heading) * DT;
  const headMax = p.headMaxDeg * DEG;
  if (car.heading > headMax) car.heading = headMax;
  else if (car.heading < -headMax) car.heading = -headMax;

  car.s += along * DT;
  car.n += v * Math.sin(car.heading) * DT;

  // Wall: the car never leaves the road, the mistake costs speed.
  const limit = p.wallX * p.halfWidthM;
  const side = car.n > limit ? 1 : car.n < -limit ? -1 : 0;
  car.wallSide = side;
  if (side !== 0) {
    car.n = side * limit;
    const floor = p.wallFloorKmh * KMH;
    const into = v * Math.sin(car.heading) * side;
    let speed = car.speed;
    if (into > 0) {
      const bounce = p.wallBounceDeg * DEG;
      // A hit counts once per approach: sliding along the wall is not a new hit every tick.
      if (Math.abs(car.heading) > bounce * 2) car.wallHits += 1;
      speed -= p.wallHitLoss * into;
      car.heading = -side * bounce;
    }
    speed -= p.wallScrape * DT;
    if (speed < floor) speed = floor < car.speed ? floor : car.speed;
    car.speed = speed;
  }
}
