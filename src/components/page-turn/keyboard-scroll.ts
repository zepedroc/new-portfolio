/**
 * The keys that scroll a page, for when nothing on the page has the focus.
 *
 * The browser scrolls whatever has the focus, and the page scrolls in an area of its own: opened
 * from an address, or from the menu, it is not in it, and the keys would do nothing.
 */

/** How far an arrow key goes, in pixels, and how much of the screen a page key does: as in Chrome. */
const LINE = 40;
const SCREENFUL = 0.875;
/** Keys pressed closer together than this add up, though the page is still on its way. */
const GLIDE_MS = 400;

let glide: { scroller: HTMLElement; top: number; at: number } | null = null;

/** Where a key takes a page scrolled to `from`, or null for a key that does not scroll. */
function destination({ key, shiftKey }: KeyboardEvent, from: number, scroller: HTMLElement): number | null {
  const screenful = scroller.clientHeight * SCREENFUL;
  if (key === ' ') return from + (shiftKey ? -screenful : screenful);
  if (shiftKey) return null;
  switch (key) {
    case 'ArrowDown':
      return from + LINE;
    case 'ArrowUp':
      return from - LINE;
    case 'PageDown':
      return from + screenful;
    case 'PageUp':
      return from - screenful;
    case 'Home':
      return 0;
    case 'End':
      return scroller.scrollHeight;
    default:
      return null;
  }
}

/** Scrolls the page as the key asks. */
export function scrollByKey(event: KeyboardEvent, scroller: HTMLElement): void {
  const now = performance.now();
  const gliding = glide?.scroller === scroller && now - glide.at < GLIDE_MS;
  const wanted = destination(event, gliding && glide ? glide.top : scroller.scrollTop, scroller);
  if (wanted === null) return;
  event.preventDefault();
  const top = Math.min(Math.max(wanted, 0), scroller.scrollHeight - scroller.clientHeight);
  glide = { scroller, top, at: now };
  // A key held down moves the page at once each time: a glide would never get going.
  const still = event.repeat || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  scroller.scrollTo({ top, behavior: still ? 'instant' : 'smooth' });
}
