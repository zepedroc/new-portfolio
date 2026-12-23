import type { Metadata, Route } from 'next';
import type { CSSProperties } from 'react';

import { TurnLink } from '@/components/page-turn/TurnLink';
import { Footage } from '@/components/side/Footage';
import { PURSUITS } from '@/data/side-missions';
import { sideMissions } from '@/lib/side-missions';

export const metadata: Metadata = { title: 'Side missions' };

/** The page is made again at most once an hour, in the background: its counts come from GitHub. */
export const revalidate = 3600;

export default async function SideMissionsPage() {
  // If GitHub cannot be asked while the page is being made again, the page stays as it was.
  const sides = await sideMissions('fail');

  return (
    <div className="min-h-screen pt-16 grid-pattern">
      <div className="max-w-5xl mx-auto px-6 lg:px-8 pt-16 pb-28 lg:pt-24">
        <header className="motion-safe:animate-fade-in-up">
          <p className="log-label flex items-center gap-3">
            <span className="log-beacon" aria-hidden="true" />
            Mission log · Entry 03
          </p>
          <h1 className="text-6xl sm:text-7xl font-thin tracking-tighter text-foreground mt-6">Side missions</h1>
          <p className="text-xl text-muted-foreground font-light mt-4">Open source and pursuits outside the missions.</p>
        </header>

        <div className="side-list motion-safe:animate-fade-in-up">
          {sides.map((side) => (
            <article key={side.number}>
              <header className="mission-header">
                {/* One alone is not numbered: a 01 promises a 02. */}
                <p className="log-label">
                  {sides.length > 1 && `Side mission ${String(side.number).padStart(2, '0')}`}
                  <span className="text-foreground">
                    {sides.length > 1 && ' · '}
                    {side.kind}
                  </span>
                </p>
                <p className="mission-period">{side.when}</p>
              </header>

              <h2 className="mission-title text-4xl sm:text-5xl font-thin tracking-tight mt-3">{side.name}</h2>
              <p className="text-foreground/85 font-light leading-relaxed mt-6 max-w-3xl">{side.summary}</p>

              <ul className="mission-stack" aria-label="Technologies">
                {side.stack.map((technology) => (
                  <li key={technology}>{technology}</li>
                ))}
              </ul>

              {side.links.length > 0 && (
                <p className="side-links">
                  {side.links.map((link) => (
                    <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" className="log-link">
                      {link.label}
                    </a>
                  ))}
                </p>
              )}
            </article>
          ))}
        </div>

        <section className="mt-24" aria-labelledby="off-duty">
          <h2 id="off-duty" className="log-label">
            Off duty
          </h2>
          <div className="side-clips">
            {PURSUITS.map((pursuit) => (
              <figure
                key={pursuit.name}
                style={pursuit.footage ? ({ '--footage-ratio': pursuit.footage.ratio } as CSSProperties) : undefined}
              >
                {pursuit.footage ? (
                  <Footage src={pursuit.footage.src} poster={pursuit.footage.poster} of={pursuit.name.toLowerCase()} />
                ) : (
                  <div className="footage" data-pending="true">
                    <span className="log-label">Footage pending</span>
                  </div>
                )}
                <figcaption className="mt-5">
                  <p className="text-3xl font-thin tracking-tight text-foreground">{pursuit.name}</p>
                  <p className="text-muted-foreground font-light leading-relaxed mt-2">{pursuit.detail}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <footer className="flex flex-wrap items-center gap-x-8 gap-y-4 mt-20">
          <TurnLink href={'/chat' as Route} className="log-link">
            Ask the AI about any of these
          </TurnLink>
          <TurnLink href={'/contact' as Route} className="log-link">
            Get in touch
          </TurnLink>
        </footer>
      </div>
    </div>
  );
}
