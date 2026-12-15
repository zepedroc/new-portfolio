'use client';

import { createContext, useContext } from 'react';

/**
 * The pages of the book, in reading order. Turning forward goes down this list. `short` is the
 * name a page goes by in the menu of a narrow screen, where the five would not fit in full.
 */
export const PAGES: ReadonlyArray<{ href: string; name: string; short?: string }> = [
  { href: '/', name: 'Home' },
  { href: '/experience', name: 'Experience', short: 'Work' },
  { href: '/side-missions', name: 'Side missions', short: 'Side' },
  { href: '/chat', name: 'Chat' },
  { href: '/contact', name: 'Contact' },
];

interface PageTurn {
  /** The page in front of the reader. Mid-turn, the route may already be on the next one. */
  page: string;
  /**
   * Go to `href` by turning the page. Says whether it is going: not to the page already shown,
   * nor while another turn is under way.
   */
  turnTo: (href: string) => boolean;
}

export const PageTurnContext = createContext<PageTurn | null>(null);

export function usePageTurn(): PageTurn {
  const context = useContext(PageTurnContext);
  if (!context) throw new Error('usePageTurn must be used inside <PageTurnProvider>.');
  return context;
}
