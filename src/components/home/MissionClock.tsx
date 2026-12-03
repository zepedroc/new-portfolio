'use client';

import { useClock } from '@/lib/use-clock';

/** The first day of the first job: February 2018. */
const LIFT_OFF = Date.UTC(2018, 1, 1);
const MILLISECONDS_IN_A_YEAR = 365.2425 * 24 * 60 * 60 * 1000;

const yearsInFlight = () => ((Date.now() - LIFT_OFF) / MILLISECONDS_IN_A_YEAR).toFixed(7);

/** Years since the first job, counting as you watch. */
export function MissionClock() {
  const years = useClock(yearsInFlight, 90);

  return (
    <span className="tabular-nums" aria-label="Years of experience">
      {years ?? '0.0000000'} <span className="text-muted-foreground">yrs</span>
    </span>
  );
}
