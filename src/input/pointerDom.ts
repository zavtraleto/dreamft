import type { Touch } from './touch';

/**
 * Thin DOM adapter: Pointer Events -> pure touch model. Coordinates are relative to `area`
 * (the letterboxed game canvas), CSS px. Mouse works like a finger while the left button is held.
 */
export function attachPointer(area: HTMLElement, touch: Touch): void {
  // Rect cached at pointerdown for move conversion.
  let left = 0;
  let top = 0;

  // Listened on document: UI overlays may cover the canvas.
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = area.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;
    touch.setArea(rect.width, rect.height);
    if (!touch.pointerDown(e.pointerId, x, y, e.timeStamp)) return;
    left = rect.left;
    top = rect.top;
    try {
      area.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic events have no active pointer (NotFoundError); capture is optional.
    }
    e.preventDefault();
  });

  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touch.activeId) return;
    touch.pointerMove(e.pointerId, e.clientX - left, e.clientY - top, e.timeStamp);
  });
  const release = (e: PointerEvent): void => {
    if (e.pointerId === touch.activeId) touch.pointerUp(e.pointerId);
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  // Losing focus may swallow pointerup (desktop mouse): treat it as a release.
  const cancelActive = (): void => {
    const id = touch.activeId;
    if (id !== null) touch.pointerUp(id);
  };
  window.addEventListener('blur', cancelActive);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') cancelActive();
  });

  // Keep iOS from scrolling, zooming, selecting or opening menus.
  const block = (e: Event): void => {
    e.preventDefault();
  };
  const opts = { passive: false };
  document.addEventListener('touchmove', block, opts);
  document.addEventListener('gesturestart', block, opts);
  document.addEventListener('dblclick', block, opts);
  document.addEventListener('contextmenu', block, opts);
}
