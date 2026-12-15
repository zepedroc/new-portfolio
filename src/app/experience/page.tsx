import type { Metadata, Route } from 'next';

import { MissionLog } from '@/components/missions/MissionLog';
import { TurnLink } from '@/components/page-turn/TurnLink';
import { MISSIONS, monthAt, monthLabel } from '@/data/missions';

export const metadata: Metadata = { title: 'Experience' };

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

export default function ExperiencePage() {
  const first = MISSIONS[MISSIONS.length - 1];
  const count = COUNT_WORDS[MISSIONS.length] ?? String(MISSIONS.length);

  return (
    <div className="min-h-screen pt-16 grid-pattern">
      <div className="max-w-5xl mx-auto px-6 lg:px-8 pt-16 pb-28 lg:pt-24">
        <header className="motion-safe:animate-fade-in-up">
          <p className="log-label flex items-center gap-3">
            <span className="log-beacon" aria-hidden="true" />
            Mission log · Entry 02
          </p>
          <h1 className="text-6xl sm:text-7xl font-thin tracking-tighter text-foreground mt-6">Experience</h1>
          <p className="text-xl text-muted-foreground font-light mt-4">
            {count} missions since lift-off{first ? ` in ${monthLabel(first.start)}` : ''}.
          </p>
        </header>

        <MissionLog today={monthAt(new Date())} />

        <footer className="flex flex-wrap items-center gap-x-8 gap-y-4 mt-4 pl-[var(--flight-gutter)]">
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
