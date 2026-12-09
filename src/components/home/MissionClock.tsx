'use client';

import { useClock } from '@/lib/use-clock';
import { yearsInFlight } from '@/lib/years-in-flight';

const yearsNow = () => yearsInFlight(Date.now());

/**
 * Years since the first job, counting as you watch.
 *
 * @param initial The count when the page was made on the server, shown until the browser's own
 *   clock takes over: what a page read without scripts, or a link preview, shows.
 */
export function MissionClock({ initial }: { initial: string }) {
  const years = useClock(yearsNow, 90);

  return (
    <span className="tabular-nums">
      {years ?? initial} <span className="text-muted-foreground">yrs</span>
    </span>
  );
}
