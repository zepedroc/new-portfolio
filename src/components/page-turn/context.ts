'use client';

import { createContext, useContext } from 'react';

/** The pages of the book, in reading order. Turning forward goes down this list. */
export const PAGES: ReadonlyArray<{ href: string; name: string }> = [
  { href: '/', name: 'Home' },
  { href: '/experience', name: 'Experience' },
  { href: '/chat', name: 'Chat' },
  { href: '/contact', name: 'Contact' },
];

interface PageTurn {
  /** The page in front of the reader. Mid-turn, the route may already be on the next one. */
  page: string;
  /** Go to `href` by turning the page. */
  turnTo: (href: string) => void;
}

export const PageTurnContext = createContext<PageTurn | null>(null);

export function usePageTurn(): PageTurn {
  const context = useContext(PageTurnContext);
  if (!context) throw new Error('usePageTurn must be used inside <PageTurnProvider>.');
  return context;
}
