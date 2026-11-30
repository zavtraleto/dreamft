/** Desktop controls for checks in the browser: ArrowLeft / ArrowRight steer, ArrowDown pulls back. */
export interface Keyboard {
  steer(): number;
  back(): boolean;
}

export function attachKeyboard(target: Window): Keyboard {
  let left = false;
  let right = false;
  let down = false;
  const set = (code: string, on: boolean): boolean => {
    if (code === 'ArrowLeft') left = on;
    else if (code === 'ArrowRight') right = on;
    else if (code === 'ArrowDown') down = on;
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
    down = false;
  });
  return { steer: () => (right ? 1 : 0) - (left ? 1 : 0), back: () => down };
}
