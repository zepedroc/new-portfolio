'use client';

import { type PointerEvent as ReactPointerEvent, type ReactNode, useCallback, useEffect, useMemo, useRef } from 'react';

import type { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';

import { PAGE_ORDER, PageTurnContext } from './context';
import type { TurnSide } from './curl';
import { TurnController } from './turn-controller';

/** A route that never shows up must not leave a turn hanging. */
const ARRIVAL_TIMEOUT_MS = 8000;

const indexOfPage = (href: string) => PAGE_ORDER.indexOf(href as (typeof PAGE_ORDER)[number]);

const sideBetween = (from: string, to: string): TurnSide => {
  const fromIndex = indexOfPage(from);
  const toIndex = indexOfPage(to);
  return fromIndex >= 0 && toIndex >= 0 && toIndex < fromIndex ? 'backward' : 'forward';
};

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
 * route changes through `turnTo`, a `TurnLink`, a drag on a bottom corner, or an arrow key.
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
  const nextPage = pageIndex >= 0 ? PAGE_ORDER[pageIndex + 1] : undefined;
  const previousPage = pageIndex > 0 ? PAGE_ORDER[pageIndex - 1] : undefined;

  // Arrow keys turn the page, unless the reader is typing.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTyping(event.target)) return;
      if (event.key === 'ArrowRight' && nextPage) turnTo(nextPage);
      if (event.key === 'ArrowLeft' && previousPage) turnTo(previousPage);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nextPage, previousPage, turnTo]);

  // Both corners stay mounted whatever the page: the route changes in the middle of a drag,
  // and a corner that unmounted then would take the pointer, and the end of the drag, with it.
  const cornerProps = (href: string | undefined, side: TurnSide) => ({
    className: 'page-corner',
    'data-side': side,
    'data-disabled': href ? undefined : 'true',
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
      const controller = controllerRef.current;
      if (!href || !controller || controller.busy || event.button !== 0 || prefersReducedMotion()) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      void controller.beginDrag(href, side, { x: event.clientX, y: event.clientY });
    },
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      controllerRef.current?.moveDrag({ x: event.clientX, y: event.clientY });
    },
    onPointerUp: () => void controllerRef.current?.endDrag(),
    onPointerCancel: () => void controllerRef.current?.endDrag(),
    onLostPointerCapture: () => void controllerRef.current?.endDrag(),
  });

  const context = useMemo(() => ({ turnTo }), [turnTo]);

  return (
    <PageTurnContext.Provider value={context}>
      <div ref={sheetRef} className="page-sheet">
        {header}
        <div ref={scrollRef} className="page-sheet-scroll">
          {children}
        </div>
      </div>

      <canvas ref={canvasRef} className="page-turn-canvas" aria-hidden="true" />

      <div title="Drag to turn the page" {...cornerProps(nextPage, 'forward')} />
      <div title="Drag to turn back" {...cornerProps(previousPage, 'backward')} />
    </PageTurnContext.Provider>
  );
}
