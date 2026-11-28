/** Desktop steering for checks in the browser: ArrowLeft / ArrowRight (both = 0). */
export interface Keyboard {
  steer(): number;
}

export function attachKeyboard(target: Window): Keyboard {
  let left = false;
  let right = false;
  const set = (code: string, down: boolean): boolean => {
    if (code === 'ArrowLeft') left = down;
    else if (code === 'ArrowRight') right = down;
    else return false;
    return true;
  };
  target.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (set(e.code, true)) e.preventDefault();
  });
  target.addEventListener('keyup', (e) => {
    if (set(e.code, false)) e.preventDefault();
  });
  target.addEventListener('blur', () => {
    left = false;
    right = false;
  });
  return { steer: () => (right ? 1 : 0) - (left ? 1 : 0) };
}
