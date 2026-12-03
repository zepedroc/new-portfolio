'use client';

import { type ReactNode, useContext, useState } from 'react';

import {
  GlobalLayoutRouterContext,
  LayoutRouterContext,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';

interface PageLayerProps {
  /** Is this layer's page the route the browser is on? */
  current: boolean;
  /** Kept alive but out of sight. */
  hidden: boolean;
  /** The route outlet, as the layout received it. */
  children: ReactNode;
}

/**
 * One page of the book, in a scroll area of its own, which goes on showing that page after the
 * route has moved on.
 *
 * The route outlet draws whatever route Next's router contexts name, and unmounts a page the
 * instant the route leaves it. A layer hands the outlet the contexts of its own page instead, for
 * as long as it is mounted: the page stays as it is, state, scroll and running animations
 * included, until the layer itself goes. That is what lets a page be photographed after the route
 * has left it, and come back untouched when a drag is let go.
 *
 * These two contexts are not part of Next's public API: check this when upgrading Next.
 */
export function PageLayer({ current, hidden, children }: PageLayerProps) {
  const layout = useContext(LayoutRouterContext);
  // The global one is held too: through it Next would scroll a page the route has left to its top.
  const global = useContext(GlobalLayoutRouterContext);
  const [held, setHeld] = useState({ layout, global });
  // While the route is this page, follow it; once it leaves, keep the last of it.
  if (current && (held.layout !== layout || held.global !== global)) setHeld({ layout, global });
  const contexts = current ? { layout, global } : held;

  return (
    <GlobalLayoutRouterContext.Provider value={contexts.global}>
      <LayoutRouterContext.Provider value={contexts.layout}>
        <div className="page-sheet-scroll" data-hidden={hidden ? 'true' : undefined}>
          {children}
        </div>
      </LayoutRouterContext.Provider>
    </GlobalLayoutRouterContext.Provider>
  );
}
