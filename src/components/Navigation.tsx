'use client';

import type { Route } from 'next';

import { TurnLink } from '@/components/page-turn/TurnLink';
import { PAGES, usePageTurn } from '@/components/page-turn/context';

/**
 * The running head of the book: whose it is on the left, and its pages, numbered in reading
 * order, on the right. It is set like the corners at the bottom of the screen, which name the
 * pages on either side of this one.
 */
const Navigation = () => {
  // The page in front of the reader, not the route: the menu turns with its page.
  const { page } = usePageTurn();

  return (
    <nav className="site-nav" aria-label="Pages">
      <TurnLink href={'/' as Route} className="site-nav-brand" aria-label="José Mota, home">
        {/* A phone has room for the initials only. */}
        <span className="site-nav-wide">José Mota</span>
        <span className="site-nav-narrow">JM</span>
      </TurnLink>

      <ol className="site-nav-pages">
        {PAGES.map(({ href, name, short }, index) => {
          const current = page === href;
          return (
            <li key={href}>
              <TurnLink href={href as Route} className="site-nav-link" aria-current={current ? 'page' : undefined}>
                {current && <span className="log-beacon" aria-hidden="true" />}
                <span className="site-nav-number site-nav-wide">{String(index + 1).padStart(2, '0')}</span>
                {short ? (
                  <>
                    <span className="site-nav-wide">{name}</span>
                    <span className="site-nav-narrow">{short}</span>
                  </>
                ) : (
                  name
                )}
              </TurnLink>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

export default Navigation;
