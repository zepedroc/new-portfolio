'use client';

import type { ComponentProps, MouseEvent } from 'react';

import type { Route } from 'next';
import Link from 'next/link';

import { usePageTurn } from './context';

type TurnLinkProps = Omit<ComponentProps<typeof Link>, 'href'> & {
  href: Route;
  /** Run just before the page turns: not on a click that the browser takes to another tab. */
  onTurn?: () => void;
};

/** A link to another page of the book: following it turns the page. */
export function TurnLink({ href, onClick, onTurn, ...props }: TurnLinkProps) {
  const { turnTo } = usePageTurn();

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    // Leave new-tab and other modified clicks to the browser.
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onTurn?.();
    turnTo(href);
  };

  return <Link href={href} onClick={handleClick} {...props} />;
}
