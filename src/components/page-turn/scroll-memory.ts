/**
 * Where each page was left scrolled, by entry of the browser's history. Each visit draws a page
 * anew in a scroll area of its own, which the browser knows nothing of: going back to a page puts
 * it back where it was from here.
 */

/** The part of the Navigation API used here; TypeScript does not describe it yet. */
type WithNavigation = Window & { navigation?: { currentEntry: { key: string } | null } };

/**
 * The entry of the browser's history the reader is on. Where the browser does not say, the page
 * stands in for it: a page visited twice then comes back where it was last left.
 */
const entryKey = () => (window as WithNavigation).navigation?.currentEntry?.key ?? window.location.pathname;

const scrollByEntry = new Map<string, number>();
/** The entry the browser has just gone back or forward to: its page is to be put back as it was. */
let traversedTo: string | null = null;

/** The reader scrolled the page of the entry they are on. */
export const rememberScroll = (scrollTop: number): void => {
  scrollByEntry.set(entryKey(), scrollTop);
};

/** The browser went back or forward. */
export const noteTraversal = (): void => {
  traversedTo = entryKey();
};

/**
 * Where to put a page just drawn: where it was left, when the browser has just gone back or
 * forward to it, and otherwise null, for the top. Answers once per trip through the history.
 */
export const scrollToRestore = (): number | null => {
  const entry = entryKey();
  if (traversedTo !== entry) return null;
  traversedTo = null;
  return scrollByEntry.get(entry) ?? 0;
};
