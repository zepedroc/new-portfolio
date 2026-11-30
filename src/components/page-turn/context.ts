'use client';

import { createContext, useContext } from 'react';

/** The pages of the book, in reading order. Turning forward goes down this list. */
export const PAGE_ORDER = ['/', '/experience', '/chat', '/contact'] as const;

interface PageTurn {
  /** Go to `href` by turning the page. */
  turnTo: (href: string) => void;
}

export const PageTurnContext = createContext<PageTurn | null>(null);

export function usePageTurn(): PageTurn {
  const context = useContext(PageTurnContext);
  if (!context) throw new Error('usePageTurn must be used inside <PageTurnProvider>.');
  return context;
}
