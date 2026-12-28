'use client';

import { useEffect, useRef, useState } from 'react';

import { MISSIONS, type Mission, durationLabel, monthAt, monthLabel, monthNumber, periodLabel } from '@/data/missions';
import { afterTheTurn, takeArrival } from '@/lib/mission-control';
import { useClock } from '@/lib/use-clock';

/** This month, as 'YYYY-MM'. */
const thisMonth = () => monthAt(new Date());

const idOf =(mission: Mission) => `mission-${String(mission.number).padStart(2, '0')}`;
const numberOf = (mission: Mission) => String(mission.number).padStart(2, '0');

/** A leg of the trajectory this narrow, in percent, has its number beside it and not above. */
const NARROW_LEG = 4;
/** How far below the top of a mission its node sits on the path, in pixels. Keep in step with index.css. */
const NODE_DROP = 10;
/** How long a mission the visitor was sent to see stays lit. */
const SPOTLIGHT_MS = 2600;

/**
 * The missions on one line of time, from the first year to this month: how long each lasted,
 * and where they overlapped. A leg takes the reader to its mission.
 */
function Trajectory({ now, current }: { now: string; current: string | null }) {
  const chronological = [...MISSIONS].sort((a, b) => monthNumber(a.start) - monthNumber(b.start));
  const first = chronological[0];
  if (!first) return null;

  const from = Math.floor(monthNumber(first.start) / 12) * 12;
  const to = monthNumber(now) + 1;
  const span = to - from;
  const percent = (month: number) => ((month - from) / span) * 100;

  // The missions fly on one line. A mission flown during another (as Celfinet was, through
  // Helppier) is laid over that one's leg instead of above it.
  const spans = chronological.map((mission) => {
    const start = monthNumber(mission.start);
    return { mission, start, end: mission.end ? monthNumber(mission.end) : to };
  });
  const legs = spans.map(({ mission, start, end }) => ({
    mission,
    inside: spans.some((other) => other.mission !== mission && other.start < start && end <= other.end),
    left: percent(start),
    width: Math.max(percent(Math.max(end, start + 1)) - percent(start), 0),
  }));

  const years: number[] = [];
  for (let year = from / 12; year * 12 < to; year++) years.push(year);

  return (
    <div className="trajectory" role="group" aria-label="Timeline of the missions">
      <div className="trajectory-track" />
      {years.map((year) => (
        <span key={year} className="trajectory-year" style={{ left: `${percent(year * 12)}%` }}>
          <span className="trajectory-year-name">{year}</span>
        </span>
      ))}
      {legs.map(({ mission, inside, left, width }) => (
        <button
          key={mission.number}
          type="button"
          className="trajectory-leg"
          data-inside={inside ? 'true' : undefined}
          // Beside a leg laid over another, its number would sit on that one's bar.
          data-narrow={width < NARROW_LEG && !inside ? 'true' : undefined}
          data-current={current === idOf(mission) ? 'true' : undefined}
          data-active={mission.end ? undefined : 'true'}
          style={{ left: `${left}%`, width: `${width}%` }}
          title={`${mission.company} · ${periodLabel(mission.start, mission.end)}`}
          aria-label={`Go to mission ${mission.number}, ${mission.company}`}
          onClick={() => document.getElementById(idOf(mission))?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        >
          <span className="trajectory-number">{numberOf(mission)}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * The missions as a log, the latest first, strung along a flight path. The path fills as the
 * page is read, a mission's node lights as the path reaches it, and each mission comes into
 * view the first time it is scrolled to.
 *
 * @param today This month as the server knew it ('YYYY-MM'), until the browser says better.
 */
export function MissionLog({ today }: { today: string }) {
  const now = useClock(thisMonth) ?? today;
  const [current, setCurrent] = useState<string | null>(null);
  const flightRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  // Sent here by the chat to see one mission: once the page has turned, bring it into view.
  useEffect(() => {
    const wanted = takeArrival()?.mission;
    const mission = MISSIONS.find((entry) => entry.number === wanted);
    if (!mission) return;
    afterTheTurn(() => {
      const target = document.getElementById(idOf(mission));
      if (!target) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      target.dataset.spotlight = 'true';
      window.setTimeout(() => delete target.dataset.spotlight, SPOTLIGHT_MS);
    });
  }, []);

  useEffect(() => {
    const flight = flightRef.current;
    const rail = railRef.current;
    if (!flight || !rail) return;

    // The page scrolls inside the sheet, not in the window.
    const scroller = flight.closest<HTMLElement>('.page-sheet-scroll');
    const stops = Array.from(flight.querySelectorAll<HTMLElement>('[data-stop]'));
    flight.dataset.live = 'true';

    let frame = 0;
    const update = () => {
      frame = 0;
      const viewTop = scroller ? scroller.getBoundingClientRect().top : 0;
      const viewHeight = scroller ? scroller.clientHeight : window.innerHeight;
      const scrollable = scroller ? scroller.scrollHeight - scroller.clientHeight : 0;
      const progress = scrollable > 0 && scroller ? scroller.scrollTop / scrollable : 0;

      // The head of the path sits a third of the way down the screen at the top of the page and
      // near its foot at the end, so that the last stop is reached when the page runs out.
      const railTop = rail.getBoundingClientRect().top;
      const head = viewTop + viewHeight * (0.36 + 0.56 * progress) - railTop;
      const firstStop = (stops[0]?.getBoundingClientRect().top ?? railTop) - railTop + NODE_DROP;
      // The path ends at its last stop, not at the foot of the list.
      const lastStop = (stops[stops.length - 1]?.getBoundingClientRect().top ?? railTop) - railTop + NODE_DROP;
      rail.style.height = `${lastStop}px`;
      const flown = Math.min(Math.max(head, firstStop), lastStop);
      rail.style.setProperty('--flown', `${flown}px`);

      let reached: string | null = null;
      for (const stop of stops) {
        const top = stop.getBoundingClientRect().top;
        const passed = top - railTop + NODE_DROP <= flown + 1;
        stop.dataset.passed = String(passed);
        if (top < viewTop + viewHeight * 0.9) stop.dataset.seen = 'true';
        if (passed && stop.id) reached = stop.id;
      }
      setCurrent(reached);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    const target: HTMLElement | Window = scroller ?? window;
    target.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      target.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  return (
    <>
      <Trajectory now={now} current={current} />

      <div ref={flightRef} className="flight">
        <div ref={railRef} className="flight-rail" aria-hidden="true" />

        {MISSIONS.map((mission) => (
          <article key={mission.number} id={idOf(mission)} className="mission" data-stop>
            <span className="mission-node" aria-hidden="true" />
            <div className="mission-body">
              <header className="mission-header">
                <p className="log-label flex items-center gap-3">
                  {!mission.end && <span className="log-beacon" aria-hidden="true" />}
                  Mission {numberOf(mission)}
                  {!mission.end && <span className="text-foreground">· Active</span>}
                </p>
                <p className="mission-period">
                  {periodLabel(mission.start, mission.end)}
                  <span className="text-foreground"> · {durationLabel(mission.start, mission.end ?? now)}</span>
                </p>
              </header>

              <h2 className="mission-title text-4xl sm:text-5xl font-thin tracking-tight mt-3">
                {mission.company}
                {mission.via && <span className="mission-via"> via {mission.via}</span>}
              </h2>
              <p className="text-lg text-muted-foreground font-light mt-2">
                {mission.role} · {mission.location}
              </p>

              <p className="text-foreground/85 font-light leading-relaxed mt-6 max-w-3xl">{mission.summary}</p>

              {/* A mission its summary says all of has none. */}
              {mission.highlights.length > 0 && (
                <ul className="mission-highlights">
                  {mission.highlights.map((highlight) => (
                    <li key={highlight.text}>
                      {highlight.when && <span className="mission-when">{highlight.when}</span>}
                      <span>{highlight.text}</span>
                    </li>
                  ))}
                </ul>
              )}

              <ul className="mission-stack" aria-label="Technologies">
                {mission.stack.map((technology) => (
                  <li key={technology}>{technology}</li>
                ))}
              </ul>
            </div>
          </article>
        ))}

        <div className="mission mission-origin" data-stop>
          <span className="mission-node" aria-hidden="true" />
          <div className="mission-body">
            <p className="log-label">Lift-off</p>
            <p className="mission-period mt-1">{monthLabel(MISSIONS[MISSIONS.length - 1]?.start ?? today)}</p>
          </div>
        </div>
      </div>
    </>
  );
}
