'use client';

import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';

import { PageLayer } from './PageLayer';
import { PAGES, PageTurnContext } from './context';
import type { TurnSide } from './curl';
import { scrollByKey } from './keyboard-scroll';
import { noteTraversal } from './scroll-memory';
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

/** Has the reader pinched the page larger than the screen? A finger then moves the view over it. */
const isZoomedIn = () => (window.visualViewport?.scale ?? 1) > 1.01;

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

/** The part of the Navigation API used here; TypeScript does not describe it yet. */
interface BrowserNavigation extends EventTarget {
  readonly currentEntry: { readonly index: number } | null;
}
interface EntryChangeEvent extends Event {
  readonly navigationType: string | null;
  readonly from: { readonly index: number };
}

const browserNavigation = () => (window as Window & { navigation?: BrowserNavigation }).navigation;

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

interface PageCornerProps {
  /** The page this corner turns to, when there is one that way. */
  page: { href: string; name: string } | undefined;
  side: TurnSide;
  controllerRef: RefObject<TurnController | null>;
  /** Go to a page as a link would: what a press does when the page is not to move. */
  turnTo: (href: string) => boolean;
}

/**
 * A bottom corner of the sheet. It names the page it turns to, and can be dragged or pressed. It
 * is for a mouse: the menu and the keyboard reach the same pages, so it is hidden from touch
 * screens and screen readers.
 */
function PageCorner({ page, side, controllerRef, turnTo }: PageCornerProps) {
  const endDrag = () => void controllerRef.current?.endDrag();
  return (
    <div
      className="page-corner"
      data-side={side}
      data-disabled={page ? undefined : 'true'}
      aria-hidden
      // A press here must not start a selection. Safari would select the labels as the corner is
      // dragged and, the next time, drag that selection as text to drop somewhere: the pointer is
      // then never said to be let go, and the sheet stays in the air.
      onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) => event.preventDefault()}
      onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
        const controller = controllerRef.current;
        if (!page || event.button !== 0) return;
        // Nothing to drag where the page is not to move: a press goes to the page all the same.
        if (!controller || prefersReducedMotion()) {
          turnTo(page.href);
          return;
        }
        if (controller.busy) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        void controller.beginDrag(page.href, side, { x: event.clientX, y: event.clientY });
      }}
      onPointerMove={(event: ReactPointerEvent<HTMLDivElement>) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        controllerRef.current?.moveDrag({ x: event.clientX, y: event.clientY });
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
    >
      <span className="page-corner-label">{page?.name}</span>
    </div>
  );
}

interface PageTurnProviderProps {
  /** Fixed chrome that belongs to the page and turns with it, such as the navigation. */
  header?: ReactNode;
  children: ReactNode;
}

/**
 * Makes the app a book: wraps the current route in a sheet, and turns that sheet when the
 * route changes through `turnTo`, a `TurnLink`, a drag on a bottom corner, a sideways swipe on a
 * touch screen, an arrow key, or the browser's back and forward buttons.
 */
export function PageTurnProvider({ header, children }: PageTurnProviderProps) {
  const router = useRouter();
  const pathname = usePathname();

  // The page the reader is looking at. It is the route, except for the moment a turn needs to
  // photograph the page the route has just left: the swap is made under the photograph.
  const [shown, setShown] = useState(pathname);
  // The page a drag started from, kept alive out of sight until the drag is settled.
  const [kept, setKept] = useState<string | null>(null);

  const sheetRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<TurnController | null>(null);

  const pathnameRef = useRef(pathname);
  const shownRef = useRef(shown);
  const waitingRef = useRef<Array<{ href: string; resolve: () => void }>>([]);
  /** The route a turn asked for: it is shown as soon as it is there. */
  const expectedRef = useRef<string | null>(null);
  /** The page the last turn left, for a drag let go too early to go back to. */
  const originRef = useRef(pathname);
  /** The last trip through the browser's history: to which page, and which way. */
  const traversalRef = useRef<{ to: string; side: TurnSide } | null>(null);
  /** A finger on the page that may be, or already is, turning it. `side` is set once it is. */
  const swipeRef = useRef<{ pointerId: number; x: number; y: number; side: TurnSide | null } | null>(null);

  // Swapping pages waits for the new one to be ready to draw, with the old one still up.
  const show = useCallback((href: string) => startTransition(() => setShown(href)), []);

  // A page is "there" once it has rendered and the browser has painted it.
  useEffect(() => {
    shownRef.current = shown;
    const arrived = waitingRef.current.filter((waiting) => waiting.href === shown);
    if (arrived.length === 0) return;
    waitingRef.current = waitingRef.current.filter((waiting) => waiting.href !== shown);
    requestAnimationFrame(() => requestAnimationFrame(() => arrived.forEach((waiting) => waiting.resolve())));
  }, [shown]);

  const arrivalOf = useCallback(
    (href: string) =>
      new Promise<void>((resolve) => {
        if (shownRef.current === href) {
          resolve();
          return;
        }
        waitingRef.current.push({ href, resolve });
        setTimeout(resolve, ARRIVAL_TIMEOUT_MS);
      }),
    [],
  );

  // A page brought back by the browser's back and forward buttons comes back where it was left.
  useEffect(() => {
    window.addEventListener('popstate', noteTraversal);
    return () => window.removeEventListener('popstate', noteTraversal);
  }, []);

  // Back and forward in the browser's history turn the page that same way, where the browser
  // says which way it went. Where it does not, the order of the pages decides, as for a link.
  useEffect(() => {
    const navigation = browserNavigation();
    if (!navigation) return;
    const onEntryChange = (event: Event) => {
      const { navigationType, from } = event as EntryChangeEvent;
      const index = navigation.currentEntry?.index ?? -1;
      if (navigationType !== 'traverse' || index < 0 || from.index < 0 || index === from.index) return;
      traversalRef.current = { to: window.location.pathname, side: index < from.index ? 'backward' : 'forward' };
    };
    navigation.addEventListener('currententrychange', onEntryChange);
    return () => navigation.removeEventListener('currententrychange', onEntryChange);
  }, []);

  // The route changed. A turn that asked for it has the old page under its photograph already.
  // Otherwise it changed by itself, as the browser's back and forward buttons do: the old page
  // stays up until it is photographed, and then turns like any other.
  useEffect(() => {
    pathnameRef.current = pathname;
    const traversal = traversalRef.current;
    traversalRef.current = null;
    if (pathname === shownRef.current) return;

    const controller = controllerRef.current;
    const expected = expectedRef.current === pathname;
    if (expected) expectedRef.current = null;
    if (expected || !controller || prefersReducedMotion()) {
      show(pathname);
      return;
    }
    if (controller.busy) {
      // Under the photograph the swap is not seen. Before it is laid, leave things be: the turn
      // being prepared goes on to a route of its own, or picks this one up when it ends.
      if (controller.covering) show(pathname);
      return;
    }
    const side = traversal?.to === pathname ? traversal.side : sideBetween(shownRef.current, pathname);
    void controller.follow(side);
  }, [pathname, show]);

  useEffect(() => {
    const controller = new TurnController({
      sheet: () => sheetRef.current,
      canvas: () => canvasRef.current,
      navigate: (href, keepOrigin = false) => {
        originRef.current = shownRef.current;
        if (keepOrigin) setKept(shownRef.current);
        expectedRef.current = href;
        const arrival = arrivalOf(href);
        if (pathnameRef.current === href) show(href);
        else router.push(href as Route);
        return arrival;
      },
      catchUp: () => {
        const href = pathnameRef.current;
        expectedRef.current = href;
        const arrival = arrivalOf(href);
        show(href);
        return arrival;
      },
      retreat: () => {
        const origin = originRef.current;
        expectedRef.current = origin;
        const arrival = arrivalOf(origin);
        // Going back is only right while the route is still the one the turn went to.
        if (pathnameRef.current === origin) show(origin);
        else router.back();
        return arrival;
      },
      onBusyChange: (busy) => {
        if (busy) {
          document.documentElement.dataset.turning = 'true';
          return;
        }
        delete document.documentElement.dataset.turning;
        expectedRef.current = null;
        setKept(null);
        // Whatever happened during the turn, it ends on the route the browser is on.
        show(pathnameRef.current);
      },
    });
    controllerRef.current = controller;

    // Fetch the renderer when the browser has a moment, so the first turn starts at once. Not
    // where the pages are not to move: there it would hold a graphics context for nothing.
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 400));
    const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
    const warmUp = idle(() => {
      if (!prefersReducedMotion()) void controller.warmUp();
    });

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
  }, [arrivalOf, router, show]);

  const turnTo = useCallback(
    (href: string) => {
      const from = pathnameRef.current;
      if (href === from) return false;
      const controller = controllerRef.current;
      if (!controller || prefersReducedMotion()) {
        router.push(href as Route);
        return true;
      }
      if (controller.busy) return false;
      void controller.turnTo(href, sideBetween(from, href));
      return true;
    },
    [router],
  );

  const pageIndex = indexOfPage(shown);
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

  // The keys that scroll do so from the start: with the focus on the menu, or nowhere yet, the
  // browser would look for something to scroll outside the page. On the page it finds it itself.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || controllerRef.current?.busy) return;
      const sheet = sheetRef.current;
      const scroller = sheet?.querySelector<HTMLElement>('.page-sheet-scroll:not([data-hidden])');
      const active = document.activeElement;
      if (!sheet || !scroller || scroller.contains(active)) return;
      if (active && active !== document.body && !sheet.contains(active)) return;
      scrollByKey(event, scroller);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // The style sheet keeps sideways fingers from the browser, for the swipe. Zoomed in there is no
  // swipe, and the browser is to have them back: without them the view would only go up and down.
  // It is told which edge of the page the view is at, too, if any.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;
    const noteZoom = () => {
      if (!isZoomedIn()) {
        root.removeAttribute('data-zoomed');
        return;
      }
      const atRight = view.offsetLeft + view.width >= root.clientWidth - 1;
      root.setAttribute('data-zoomed', view.offsetLeft <= 1 ? 'left' : atRight ? 'right' : 'inside');
    };
    noteZoom();
    view.addEventListener('resize', noteZoom);
    view.addEventListener('scroll', noteZoom);
    return () => {
      view.removeEventListener('resize', noteZoom);
      view.removeEventListener('scroll', noteZoom);
      root.removeAttribute('data-zoomed');
    };
  }, []);

  const endSwipe = (event: ReactPointerEvent<HTMLDivElement>) => {
    const swipe = swipeRef.current;
    if (!swipe || swipe.pointerId !== event.pointerId) return;
    swipeRef.current = null;
    if (swipe.side) void controllerRef.current?.endDrag();
  };

  // On a touch screen a finger drawn sideways across the page turns it: to the left for the next
  // page, to the right for the one before. The sheet's corner goes where the finger would have
  // pulled it, only further, so a short swipe is enough.
  const sheetProps = {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType !== 'touch') return;
      // A second finger is not a new swipe. When the first has not moved a sheet yet the two are a
      // pinch, whose fingers also go sideways; otherwise the first goes on, and is let go of as usual.
      if (!event.isPrimary) {
        if (!swipeRef.current?.side) swipeRef.current = null;
        return;
      }
      swipeRef.current = null;
      const controller = controllerRef.current;
      if (!controller || controller.busy || prefersReducedMotion() || isZoomedIn()) return;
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

  const context = useMemo(() => ({ page: shown, turnTo }), [shown, turnTo]);

  // In an order that never changes: a layer moved in the document would lose its scroll.
  const layers = Array.from(new Set(kept === null ? [shown] : [shown, kept])).sort();

  return (
    <PageTurnContext.Provider value={context}>
      <div ref={sheetRef} className="page-sheet" {...sheetProps}>
        {header}
        {layers.map((href) => (
          <PageLayer key={href} current={href === pathname} hidden={href !== shown}>
            {children}
          </PageLayer>
        ))}
      </div>

      <canvas ref={canvasRef} className="page-turn-canvas" aria-hidden="true" />

      {/* Both corners stay mounted whatever the page: the route changes in the middle of a drag,
          and a corner that unmounted then would take the pointer, and the end of the drag, with it. */}
      <PageCorner page={nextPage} side="forward" controllerRef={controllerRef} turnTo={turnTo} />
      <PageCorner page={previousPage} side="backward" controllerRef={controllerRef} turnTo={turnTo} />
    </PageTurnContext.Provider>
  );
}
