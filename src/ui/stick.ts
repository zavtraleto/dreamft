import type { Touch, TouchConfig } from '../input/touch';

// Same look as the speedometer: light shapes with a hard dark outline, no blur, no transitions.
const STYLE = `
#stick{position:fixed;left:0;top:0;pointer-events:none;z-index:4;display:none;border-radius:50%;
box-sizing:border-box;border:2px solid rgba(232,232,232,0.75);background:rgba(12,12,18,0.22);
box-shadow:0 0 0 1px #0c0c12,inset 0 0 0 1px #0c0c12}
#stick .knob{position:absolute;left:50%;top:50%;border-radius:50%;background:rgba(232,232,232,0.85);
box-shadow:0 0 0 1px #0c0c12}
`;

/**
 * The visible stick: a ring where the finger went down, as wide as the finger travel to full
 * steer, and a knob under the finger. Shown only while the finger is down. Draws what the touch
 * model holds and decides nothing itself.
 */
export class Stick {
  private readonly root: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  private shown = false;
  private left = 0;
  private top = 0;
  private radius = -1;
  private knobRadius = -1;

  constructor(
    parent: HTMLElement,
    private readonly area: HTMLElement,
    private readonly touch: Touch,
    private readonly cfg: TouchConfig,
  ) {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
    this.root = document.createElement('div');
    this.root.id = 'stick';
    this.knob = document.createElement('div');
    this.knob.className = 'knob';
    this.root.appendChild(this.knob);
    parent.appendChild(this.root);
  }

  update(): void {
    const t = this.touch;
    const on = t.activeId !== null;
    if (on !== this.shown) {
      this.shown = on;
      this.root.style.display = on ? 'block' : 'none';
      if (on) {
        const r = this.area.getBoundingClientRect();
        this.left = r.left;
        this.top = r.top;
      }
    }
    if (!on) return;
    const radius = t.spanPx();
    const knobRadius = radius * this.cfg.stickKnob;
    if (radius !== this.radius || knobRadius !== this.knobRadius) {
      this.radius = radius;
      this.knobRadius = knobRadius;
      const s = this.root.style;
      s.width = s.height = `${radius * 2}px`;
      const k = this.knob.style;
      k.width = k.height = `${knobRadius * 2}px`;
      k.margin = `${-knobRadius}px 0 0 ${-knobRadius}px`;
    }
    this.root.style.transform = `translate(${this.left + t.originX - radius}px,${this.top + t.originY - radius}px)`;
    // The knob follows the finger and stops at the ring.
    let dx = t.fingerX - t.originX;
    let dy = t.fingerY - t.originY;
    const d = Math.hypot(dx, dy);
    if (d > radius && d > 0) {
      dx *= radius / d;
      dy *= radius / d;
    }
    this.knob.style.transform = `translate(${dx}px,${dy}px)`;
  }
}
