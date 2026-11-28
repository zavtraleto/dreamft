import type { CameraConfig, RoadConfig } from './projection';
import { focalPx, nearDistance } from './projection';
import type { BumpFeedbackConfig } from './worldSprites';

/**
 * Segments from the camera to the line where the player car is drawn (sprites.player.baseY on a
 * flat road).
 */
export function playerLineOffset(camera: CameraConfig, road: RoadConfig, baseY: number): number {
  const f = focalPx(camera);
  const horizonY = camera.horizon * camera.screenHeight;
  const scale = (baseY * camera.screenHeight - horizonY) / camera.height;
  return (f / scale - nearDistance(camera, f)) / road.segmentLength;
}

/** Short decaying camera shake when the car hits the wall (render state only). */
export class BumpFeedback {
  /** Camera x offset, road half-widths. */
  shake = 0;
  private lastHits = 0;
  private left = 0;
  private t = 0;

  constructor(private readonly cfg: BumpFeedbackConfig) {}

  /** dt = frame seconds; wallHits = the sim's hit counter (a rise is a hit). */
  update(dt: number, wallHits: number): void {
    const c = this.cfg;
    if (wallHits > this.lastHits) {
      this.left = c.shakeTime;
      this.t = 0;
    }
    this.lastHits = wallHits;
    if (this.left > 0) {
      this.t += dt;
      this.left -= dt;
      if (this.left < 0) this.left = 0;
      this.shake =
        c.shakeAmp * (this.left / c.shakeTime) * Math.sin(2 * Math.PI * c.shakeHz * this.t);
    } else this.shake = 0;
  }
}
