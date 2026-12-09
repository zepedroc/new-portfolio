import type { Route } from 'next';

import { Crew } from '@/components/crew/Crew';
import { MissionClock } from '@/components/home/MissionClock';
import { TurnLink } from '@/components/page-turn/TurnLink';
import { Button } from '@/components/ui/button';

import { yearsInFlight } from '@/lib/years-in-flight';

/** The page is made once, when the site is built: the clock shows this until the browser's takes over. */
const YEARS_WHEN_MADE = yearsInFlight(Date.now());

export default function HomePage() {
  return (
    <div className="min-h-screen pt-16 grid-pattern">
      <section className="relative overflow-hidden min-h-[calc(100vh-4rem)] flex items-center">
        <div className="w-full max-w-7xl mx-auto px-6 lg:px-8 py-10 lg:py-0">
          <div className="grid lg:grid-cols-2 gap-6 lg:gap-20 items-center">
            <div className="order-first lg:order-last">
              <Crew className="h-[40vh] min-h-[260px] lg:h-[min(72vh,720px)]" />
            </div>

            <div className="relative z-10 space-y-10 motion-safe:animate-fade-in-up text-center lg:text-left mx-auto lg:mx-0">
              <div className="space-y-6">
                <p className="log-label flex items-center gap-3 justify-center lg:justify-start">
                  <span className="log-beacon" aria-hidden="true" />
                  Mission log · Entry 01
                </p>
                <h1 className="text-6xl sm:text-7xl md:text-8xl font-thin tracking-tighter text-foreground">
                  José Mota
                </h1>
                <div className="space-y-2">
                  <p className="text-xl text-muted-foreground font-light">Software Developer</p>
                  <div className="h-px w-28 bg-foreground lg:mx-0 mx-auto"></div>
                </div>
              </div>

              <p className="text-lg text-foreground/90 font-light leading-relaxed max-w-sm mx-auto lg:mx-0">
                Passionate about clean UIs, good software and everything AI.
              </p>

              <div className="flex gap-6 items-center lg:justify-start justify-center isolate">
                {/* The link itself is the button: one control, and one stop for the Tab key. */}
                <Button
                  asChild
                  className="bg-primary text-primary-foreground hover:bg-primary/90 font-light px-4 py-3 group"
                  style={{ borderRadius: '2px' }}
                >
                  <TurnLink href={'/experience' as Route}>View Work</TurnLink>
                </Button>
                <TurnLink href={'/chat' as Route} className="log-link">
                  Ask the AI about me
                </TurnLink>
              </div>

              <dl className="log-readout">
                <div>
                  <dt>Building software for</dt>
                  <dd>
                    <MissionClock initial={YEARS_WHEN_MADE} />
                  </dd>
                </div>
                <div>
                  <dt>Base</dt>
                  <dd>Vila Real, PT</dd>
                </div>
                <div>
                  <dt>Current mission</dt>
                  <dd>Emergn</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
