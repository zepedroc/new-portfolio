import type { Metadata, Route } from 'next';

import { TurnLink } from '@/components/page-turn/TurnLink';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Not found' };

/** Shown for any address the site has no page at. It is set like the first page of the log. */
export default function NotFound() {
  return (
    <div className="min-h-screen pt-16 grid-pattern">
      <section className="min-h-[calc(100vh-4rem)] flex items-center">
        <div className="w-full max-w-5xl mx-auto px-6 lg:px-8 py-10 motion-safe:animate-fade-in-up">
          <p className="log-label flex items-center gap-3">
            <span className="log-beacon" aria-hidden="true" />
            Mission log · Entry 404
          </p>
          <h1 className="text-6xl sm:text-7xl font-thin tracking-tighter text-foreground mt-6">Not found</h1>
          <p className="text-xl text-muted-foreground font-light mt-4">There is no page at this address.</p>

          <div className="flex flex-wrap gap-6 items-center mt-10">
            <Button
              asChild
              className="bg-primary text-primary-foreground hover:bg-primary/90 font-light px-4 py-3"
              style={{ borderRadius: '2px' }}
            >
              <TurnLink href={'/' as Route}>Back to home</TurnLink>
            </Button>
            <TurnLink href={'/experience' as Route} className="log-link">
              View work
            </TurnLink>
          </div>
        </div>
      </section>
    </div>
  );
}
