import type { Route } from 'next';

import { TurnLink } from '@/components/page-turn/TurnLink';
import { Button } from '@/components/ui/button';

export default function HomePage() {
  return (
    <div className="min-h-screen pt-16 grid-pattern">
      {/* Hero Section */}
      <section className="relative overflow-hidden min-h-[calc(100vh-4rem)] flex items-center">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-20 items-center">
            <div className="space-y-12 animate-fade-in-up lg:text-left text-center mx-auto lg:mx-0">
              <div className="space-y-6">
                <h1 className="text-7xl md:text-8xl font-thin text-gradient tracking-tighter">José Mota</h1>
                <div className="space-y-2">
                  <p className="text-xl text-muted-foreground font-light">Software Developer</p>
                  <div className="h-px w-28 bg-foreground lg:mx-0 mx-auto"></div>
                </div>
              </div>

              <div className="space-y-6 max-w-sm">
                <p className="text-lg text-foreground/90 font-light leading-relaxed">
                  Passionate about clean UIs, good software and everything AI.
                </p>
              </div>

              <div className="flex gap-6 lg:justify-start justify-center isolate">
                <TurnLink href={'/experience' as Route}>
                  <Button
                    className="bg-primary text-primary-foreground hover:bg-primary/90 font-light px-4 py-3 group"
                    style={{ borderRadius: '2px' }}
                  >
                    View Work
                  </Button>
                </TurnLink>
              </div>
            </div>

            <div
              className="relative h-80 md:h-96 lg:h-[520px] xl:h-[600px] animate-slide-in-right hidden lg:block transform-gpu"
              style={{ willChange: 'transform' }}
            >
              <img src="/assets/astro.png" alt="Astronaut" className="w-full h-full object-contain" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
