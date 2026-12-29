let pressed = false;
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { pressed = true; }, true);
  // A key means the finger is up, even if its pointerup never came
  for (const end of ['pointerup', 'pointercancel', 'keydown']) window.addEventListener(end, () => { pressed = false; }, true);
}

/**
 * Runs once the tap or click that is under way has landed. Leaving a text box
 * happens as the next button is pressed: a note shown right then moves that
 * button out from under the finger, and the tap is lost (app standard 20.10).
 */
export function afterPress(run: () => void): void {
  const soon = () => { setTimeout(run, 0); };
  if (!pressed) { soon(); return; }
  const ends = ['pointerup', 'pointercancel'] as const;
  const done = () => {
    ends.forEach(e => window.removeEventListener(e, done, true));
    soon();
  };
  ends.forEach(e => window.addEventListener(e, done, true));
}
