import { useCallback, useSyncExternalStore } from 'react';

const onServer = () => null;

/**
 * Something read from the visitor's clock. It is `null` on the server, and while the page is
 * being taken over from it: the server's clock is not the visitor's. Given `everyMs`, it is read
 * again that often.
 *
 * `read` must give the same answer until the clock has moved on: a formatted time, not a `Date`.
 */
export function useClock(read: () => string, everyMs?: number): string | null {
  const subscribe = useCallback(
    (tick: () => void) => {
      if (everyMs === undefined) return () => {};
      const timer = window.setInterval(tick, everyMs);
      return () => window.clearInterval(timer);
    },
    [everyMs],
  );
  return useSyncExternalStore(subscribe, read, onServer);
}
