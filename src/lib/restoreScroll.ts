let stop: (() => void) | null = null;

/**
 * Scrolls to `top`. When the page is not that tall yet (back to a page that is still loading its
 * data), it tries again on every frame for a moment, until the page is tall enough. It stops when
 * you scroll yourself or after 1.5 s, so it never fights you.
 */
export function restoreScroll(top: number): void {
  stop?.();
  stop = null;
  window.scrollTo(0, top);
  if (Math.abs(window.scrollY - top) <= 1) return;

  const started = Date.now();
  let timer = 0;
  const end = () => {
    window.clearInterval(timer);
    for (const type of ["wheel", "touchstart", "keydown"]) window.removeEventListener(type, end);
    if (stop === end) stop = null;
  };
  timer = window.setInterval(() => {
    window.scrollTo(0, top);
    if (Math.abs(window.scrollY - top) <= 1 || Date.now() - started > 1500) end();
  }, 50);
  for (const type of ["wheel", "touchstart", "keydown"]) {
    window.addEventListener(type, end, { passive: true, once: true });
  }
  stop = end;
}
