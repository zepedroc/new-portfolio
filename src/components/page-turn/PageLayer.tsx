'use client';

import { type ReactNode, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';

import {
  GlobalLayoutRouterContext,
  LayoutRouterContext,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';

import { rememberScroll, scrollToRestore } from './scroll-memory';

/** Has the first page of the visit been drawn? Pages after it are arrived at. */
let landed = false;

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

  const scrollRef = useRef<HTMLDivElement>(null);
  /** Is this the first page of the visit? It is not arrived at, and keeps the focus where it is. */
  const landingRef = useRef(false);

  // Brought back by the browser's back or forward button: scrolled to where it was left, before
  // it is seen.
  useLayoutEffect(() => {
    const scrollTop = scrollToRestore();
    if (scrollTop !== null && scrollRef.current) scrollRef.current.scrollTop = scrollTop;
  }, []);

  // Arrived at: the page that had the focus is gone, and with it the focus. It goes to the new
  // page's title, so that the keyboard goes on from the top of it and a screen reader reads it.
  useEffect(() => {
    if (!landed) {
      landed = true;
      landingRef.current = true;
    }
    if (landingRef.current) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const title = scrollRef.current?.querySelector<HTMLElement>('h1');
    if (!title) return;
    if (!title.hasAttribute('tabindex')) title.tabIndex = -1;
    title.dataset.arrivalFocus = 'true';
    title.focus({ preventScroll: true });
  }, []);

  return (
    <GlobalLayoutRouterContext.Provider value={contexts.global}>
      <LayoutRouterContext.Provider value={contexts.layout}>
        <div
          ref={scrollRef}
          className="page-sheet-scroll"
          data-hidden={hidden ? 'true' : undefined}
          onScroll={(event) => {
            if (current) rememberScroll(event.currentTarget.scrollTop);
          }}
        >
          {children}
        </div>
      </LayoutRouterContext.Provider>
    </GlobalLayoutRouterContext.Provider>
  );
}
