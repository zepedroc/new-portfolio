/** The first day of the first job: February 2018. */
const LIFT_OFF = Date.UTC(2018, 1, 1);
const MILLISECONDS_IN_A_YEAR = 365.2425 * 24 * 60 * 60 * 1000;

/** Years since the first job at `now`, to seven places. */
export const yearsInFlight = (now: number): string => ((now - LIFT_OFF) / MILLISECONDS_IN_A_YEAR).toFixed(7);
