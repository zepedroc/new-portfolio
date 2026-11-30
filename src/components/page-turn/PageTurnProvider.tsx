'use client';

import { type PointerEvent as ReactPointerEvent, type ReactNode, useCallback, useEffect, useMemo, useRef } from 'react';

import type { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';

import { PAGES, PageTurnContext } from './context';
import type { TurnSide } from './curl';
import { TurnController } from './turn-controller';

/** A route that never shows up must not leave a turn hanging. */
const ARRIVAL_TIMEOUT_MS = 8000;

const indexOfPage = (href: string) => PAGES.findIndex((page) => page.href === href);

const sideBetween = (from: string, to: string): TurnSide => {
  const fromIndex = indexOfPage(from);
  const toIndex = indexOfPage(to);
  return fromIndex >= 0 && toIndex >= 0 && toIndex < fromIndex ? 'backward' : 'forward';
};

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A finger must go this far sideways, in pixels, before it is taken for a swipe. */
const SWIPE_SLOP = 14;
/** A touch that starts this close to a side of the screen is left to the system. */
const SWIPE_EDGE = 24;
/** How much further than the finger the sheet's corner travels. */
const SWIPE_REACH = 1.9;

/** Does a touch here already mean something sideways: typing, or content that scrolls that way? */
const hasItsOwnSideways = (target: EventTarget | null, within: Element) => {
  for (let node = target instanceof Element ? target : null; node && node !== within; node = node.parentElement) {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName)) return true;
    const { overflowX } = getComputedStyle(node);
    if ((overflowX === 'auto' || overflowX === 'scroll') && node.scrollWidth > node.clientWidth + 1) return true;
  }
  return false;
};

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

declare global {
  interface Window {
    /** Development aid: hold a turn at a given moment. See `TurnController.freeze`. */
    __pageTurn?: {
      freeze: (href: string, progress: number) => Promise<boolean>;
      release: () => void;
      busy: () => boolean;
      snapshotMs: () => number;
    };
  }
}

interface PageTurnProviderProps {
  /** Fixed chrome that belongs to the page and turns with it, such as the navigation. */
  header?: ReactNode;
  children: ReactNode;
}

/**
 * Makes the app a book: wraps the current route in a sheet, and turns that sheet when the
 * route changes through `turnTo`, a `TurnLink`, a drag on a bottom corner, a sideways swipe on a
 * touch screen, or an arrow key.
 */
export function PageTurnProvider({ header, children }: PageTurnProviderProps) {
  const router = useRouter();
  const pathname = usePathname();

  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<TurnController | null>(null);

  const pathnameRef = useRef(pathname);
  const waitingRef = useRef<Array<{ href: string; resolve: () => void }>>([]);
  const originRef = useRef({ href: pathname, scrollTop: 0 });
  /** A finger on the page that may be, or already is, turning it. `side` is set once it is. */
  const swipeRef = useRef<{ pointerId: number; x: number; y: number; side: TurnSide | null } | null>(null);

  // A route is "there" once it has rendered and the browser has painted it.
  useEffect(() => {
    pathnameRef.current = pathname;
    scrollRef.current?.scrollTo(0, 0);

    const arrived = waitingRef.current.filter((waiting) => waiting.href === pathname);
    if (arrived.length === 0) return;
    waitingRef.current = waitingRef.current.filter((waiting) => waiting.href !== pathname);
    requestAnimationFrame(() => requestAnimationFrame(() => arrived.forEach((waiting) => waiting.resolve())));
  }, [pathname]);

  const arrivalOf = useCallback(
    (href: string) =>
      new Promise<void>((resolve) => {
        if (pathnameRef.current === href) {
          resolve();
          return;
        }
        waitingRef.current.push({ href, resolve });
        setTimeout(resolve, ARRIVAL_TIMEOUT_MS);
      }),
    [],
  );

  useEffect(() => {
    const controller = new TurnController({
      sheet: () => sheetRef.current,
      canvas: () => canvasRef.current,
      navigate: (href) => {
        originRef.current = { href: pathnameRef.current, scrollTop: scrollRef.current?.scrollTop ?? 0 };
        const arrival = arrivalOf(href);
        router.push(href as Route);
        return arrival;
      },
      retreat: async () => {
        const origin = originRef.current;
        const arrival = arrivalOf(origin.href);
        router.back();
        await arrival;
        scrollRef.current?.scrollTo(0, origin.scrollTop);
      },
      onBusyChange: (busy) => {
        if (busy) document.documentElement.dataset.turning = 'true';
        else delete document.documentElement.dataset.turning;
      },
    });
    controllerRef.current = controller;

    // Fetch the renderer when the browser has a moment, so the first turn starts at once.
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 400));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const warmUp = idle(() => void controller.warmUp());

    if (process.env.NODE_ENV !== 'production') {
      window.__pageTurn = {
        freeze: (href, progress) => controller.freeze(href, sideBetween(pathnameRef.current, href), progress),
        release: () => controller.release(),
        busy: () => controller.busy,
        snapshotMs: () => controller.lastSnapshotMs,
      };
    }

    return () => {
      cancelIdle(warmUp);
      controller.dispose();
      controllerRef.current = null;
      delete window.__pageTurn;
      delete document.documentElement.dataset.turning;
    };
  }, [arrivalOf, router]);

  const turnTo = useCallback(
    (href: string) => {
      const from = pathnameRef.current;
      if (href === from) return;
      const controller = controllerRef.current;
      if (!controller || prefersReducedMotion()) {
        router.push(href as Route);
        return;
      }
      if (controller.busy) return;
      void controller.turnTo(href, sideBetween(from, href));
    },
    [router],
  );

  const pageIndex = indexOfPage(pathname);
  const nextPage = pageIndex >= 0 ? PAGES[pageIndex + 1] : undefined;
  const previousPage = pageIndex > 0 ? PAGES[pageIndex - 1] : undefined;
  const nextHref = nextPage?.href;
  const previousHref = previousPage?.href;

  // Arrow keys turn the page, unless the reader is typing.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTyping(event.target)) return;
      if (event.key === 'ArrowRight' && nextHref) turnTo(nextHref);
      if (event.key === 'ArrowLeft' && previousHref) turnTo(previousHref);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextHref, previousHref, turnTo]);

  const endSwipe = (event: ReactPointerEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    if (!swipe || swipe.pointerId !== event.pointerId) return;
    swipeRef.current = null;
    if (swipe.side) void controllerRef.current?.endDrag();
  };

  // A corner names the page it turns to, and can be dragged or pressed. It is for a mouse: the
  // menu and the keyboard reach the same pages, so it is hidden from touch screens and screen readers.
  // Both corners stay mounted whatever the page: the route changes in the middle of a drag,
  // and a corner that unmounted then would take the pointer, and the end of the drag, with it.
  const cornerProps = (page: { href: string; name: string } | undefined, side: TurnSide) => ({
    className: 'page-corner',
    'data-side': side,
    'data-disabled': page ? undefined : 'true',
    'aria-hidden': true,
    children: <span className="page-corner-label">{page?.name}</span>,
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
      const controller = controllerRef.current;
      if (!page || !controller || controller.busy || event.button !== 0 || prefersReducedMotion()) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      void controller.beginDrag(page.href, side, { x: event.clientX, y: event.clientY });
    },
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      controllerRef.current?.moveDrag({ x: event.clientX, y: event.clientY });
    },
    onPointerUp: () => void controllerRef.current?.endDrag(),
    onPointerCancel: () => void controllerRef.current?.endDrag(),
    onLostPointerCapture: () => void controllerRef.current?.endDrag(),
  });

  // On a touch screen a finger drawn sideways across the page turns it: to the left for the next
  // page, to the right for the one before. The sheet's corner goes where the finger would have
  // pulled it, only further, so a short swipe is enough.
  const sheetProps = {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
      swipeRef.current = null;
      const controller = controllerRef.current;
      if (event.pointerType !== 'touch' || !event.isPrimary) return;
      if (!controller || controller.busy || prefersReducedMotion()) return;
      // The edges of the screen belong to the system's own back and forward gestures.
      if (event.clientX < SWIPE_EDGE || event.clientX > window.innerWidth - SWIPE_EDGE) return;
      if (hasItsOwnSideways(event.target, event.currentTarget)) return;
      swipeRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, side: null };
    },
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
      const swipe = swipeRef.current;
      const controller = controllerRef.current;
      if (!swipe || !controller || swipe.pointerId !== event.pointerId) return;
      const dx = event.clientX - swipe.x;
      const dy = event.clientY - swipe.y;

      if (!swipe.side) {
        // Mostly up or down is scrolling, which is the browser's business.
        if (Math.abs(dy) > SWIPE_SLOP && Math.abs(dy) >= Math.abs(dx)) {
          swipeRef.current = null;
          return;
        }
        if (Math.abs(dx) < SWIPE_SLOP || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        const side: TurnSide = dx < 0 ? 'forward' : 'backward';
        const page = side === 'forward' ? nextPage : previousPage;
        if (!page) {
          swipeRef.current = null;
          return;
        }
        swipe.side = side;
        event.currentTarget.setPointerCapture(event.pointerId);
        // The drag starts at the corner itself, so that even a short one counts as a drag and not a tap.
        void controller.beginDrag(page.href, side, {
          x: side === 'forward' ? window.innerWidth : 0,
          y: window.innerHeight,
        });
      }

      controller.moveDrag({
        x: (swipe.side === 'forward' ? window.innerWidth : 0) + dx * SWIPE_REACH,
        y: window.innerHeight - Math.abs(dx) * 0.25 + Math.min(0, dy),
      });
    },
    onPointerUp: endSwipe,
    onPointerCancel: endSwipe,
    // Taking hold of the finger takes it from the element it first touched, which is told so,
    // and the news bubbles up to here: that is not the end of the swipe. The sheet losing it is.
    onLostPointerCapture: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) endSwipe(event);
    },
  };

  const context = useMemo(() => ({ turnTo }), [turnTo]);

  return (
    <PageTurnContext.Provider value={context}>
      <div ref={sheetRef} className="page-sheet" {...sheetProps}>
        {header}
        <div ref={scrollRef} className="page-sheet-scroll">
          {children}
        </div>
      </div>

      <canvas ref={canvasRef} className="page-turn-canvas" aria-hidden="true" />

      <div {...cornerProps(nextPage, 'forward')} />
      <div {...cornerProps(previousPage, 'backward')} />
    </PageTurnContext.Provider>
  );
}
