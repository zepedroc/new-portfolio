import {
  type TurnSide,
  type Vec2,
  autoPointer,
  autoRadius,
  clampPointer,
  cornerOf,
  curlFromPointer,
  endOf,
  progressOf,
} from './curl';
import type { SheetRenderer } from './sheet-renderer';
import type { snapshotElement } from './snapshot';

interface TurnHooks {
  /** The element that is the page: it is what gets photographed and turned. */
  sheet: () => HTMLElement | null;
  /** The transparent canvas laid over the page. */
  canvas: () => HTMLCanvasElement | null;
  /**
   * Go to a route. Resolves once that route is painted.
   * With `keepOrigin`, the page left behind stays alive out of sight, for `retreat` to bring back.
   */
  navigate: (href: string, keepOrigin?: boolean) => Promise<void>;
  /** Show the route the browser has already gone to. Resolves once that route is painted. */
  catchUp: () => Promise<void>;
  /** Undo the last `navigate`. Resolves once the page it left is painted again, as it was. */
  retreat: () => Promise<void>;
  /** Told whenever a turn starts or ends. */
  onBusyChange?: (busy: boolean) => void;
}

type Phase = 'idle' | 'preparing' | 'dragging' | 'animating' | 'frozen';

const MAX_PIXEL_RATIO = 2;
const AUTO_TURN_MS = 1150;
/**
 * Released past this share of the corner's way, a dragged sheet finishes the turn by itself.
 * The whole way is two sheet widths, so this is a third of the screen.
 */
const COMMIT_PROGRESS = 1 / 6;
/** Released faster than this (px/ms) towards the end, it also finishes. */
const FLICK_SPEED = 0.55;
const FLICK_WINDOW_MS = 120;
const TAP_DISTANCE = 8;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Runs one page turn at a time: photographs the page, lays the photograph over it as a sheet,
 * swaps the route underneath, and peels the sheet away, either by itself or under a pointer.
 */
export class TurnController {
  private phase: Phase = 'idle';
  private laid = false;
  private renderer: SheetRenderer | null = null;
  /** The renderer could not be made: no WebGL, or its code did not load. */
  private unavailable = false;
  private snapshot: typeof snapshotElement | null = null;
  private side: TurnSide = 'forward';
  private width = 0;
  private height = 0;
  private pointer: Vec2 = { x: 0, y: 0 };
  private baseRadius = 0;
  private loop = 0;

  private dragAt: Vec2 = { x: 0, y: 0 };
  private dragStart: Vec2 = { x: 0, y: 0 };
  private dragTrail: Array<{ at: Vec2; time: number }> = [];
  private releasedEarly = false;
  private arrival: Promise<void> = Promise.resolve();

  /** How long the last photograph of the page took, in milliseconds. */
  lastSnapshotMs = 0;

  constructor(private readonly hooks: TurnHooks) {}

  get busy(): boolean {
    return this.phase !== 'idle';
  }

  /** Is the photograph lying over the page? What changes underneath it is then not seen. */
  get covering(): boolean {
    return this.laid;
  }

  /** Load the renderer ahead of the first turn, so that turn does not wait for it. */
  async warmUp(): Promise<void> {
    await this.ensureRenderer();
  }

  /** Turn to `href` without a pointer: what a click on a link does. */
  turnTo(href: string, side: TurnSide): Promise<void> {
    return this.turn(side, () => this.hooks.navigate(href));
  }

  /**
   * The route changed without being asked to, as the browser's back and forward buttons do,
   * and the page shown is still the one before: turn to the new one all the same.
   */
  follow(side: TurnSide): Promise<void> {
    return this.turn(side, () => this.hooks.catchUp());
  }

  private async turn(side: TurnSide, arrive: () => Promise<void>): Promise<void> {
    if (this.phase !== 'idle') return;
    this.setPhase('preparing');

    if (!(await this.prepare(side))) {
      this.finish();
      await arrive();
      return;
    }

    await arrive();
    await this.playAuto(0);
    this.finish();
  }

  /** A pointer took hold of the corner. */
  async beginDrag(href: string, side: TurnSide, at: Vec2): Promise<void> {
    if (this.phase !== 'idle') return;
    this.setPhase('preparing');
    this.releasedEarly = false;
    this.dragAt = at;
    this.dragStart = at;
    this.dragTrail = [{ at, time: performance.now() }];

    if (!(await this.prepare(side))) {
      // No sheet to drag: go to the page as a link would, without the turn.
      this.finish();
      await this.hooks.navigate(href);
      return;
    }

    // Until the next page is there, show nothing under the sheet rather than the old page.
    // The old page is kept: letting go too early must bring it back as it was.
    const sheet = this.hooks.sheet();
    if (sheet) sheet.dataset.arriving = 'true';
    this.arrival = this.hooks.navigate(href, true).then(() => {
      if (sheet) delete sheet.dataset.arriving;
    });

    this.setPhase('dragging');
    this.pointer = clampPointer(this.dragAt, this.side, this.width, this.height);
    if (this.releasedEarly) await this.endDrag();
  }

  moveDrag(at: Vec2): void {
    this.dragAt = at;
    this.dragTrail.push({ at, time: performance.now() });
    if (this.dragTrail.length > 6) this.dragTrail.shift();
    if (this.phase === 'dragging') {
      this.pointer = clampPointer(at, this.side, this.width, this.height);
    }
  }

  async endDrag(): Promise<void> {
    if (this.phase === 'preparing') {
      this.releasedEarly = true;
      return;
    }
    if (this.phase !== 'dragging') return;
    this.setPhase('animating');

    const moved = Math.hypot(this.dragAt.x - this.dragStart.x, this.dragAt.y - this.dragStart.y);
    if (moved < TAP_DISTANCE) {
      // A tap on the corner: turn the page as a click on a link would.
      await this.arrival;
      await this.playAuto(progressOf(this.pointer, this.side, this.width, this.height));
      this.finish();
      return;
    }

    const from = this.pointer;
    const commit =
      progressOf(from, this.side, this.width, this.height) > COMMIT_PROGRESS || this.flickSpeed() > FLICK_SPEED;
    const to = commit ? endOf(this.side, this.width, this.height) : cornerOf(this.side, this.width, this.height);
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const duration = Math.min(900, Math.max(240, (distance / this.width) * 520));

    await Promise.all([
      this.animate(duration, easeOut, (t) => {
        this.pointer = clampPointer(
          { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t },
          this.side,
          this.width,
          this.height,
        );
      }),
      this.arrival,
    ]);

    // Let go too early: the sheet is flat again and hides the page coming back underneath.
    if (!commit) await this.hooks.retreat();
    this.finish();
  }

  /**
   * Development aid: turn to `href` and hold the sheet at `progress`, until `release`.
   * Lets a test look at any moment of the turn.
   */
  async freeze(href: string, side: TurnSide, progress: number): Promise<boolean> {
    if (this.phase !== 'idle') return false;
    this.setPhase('preparing');
    if (!(await this.prepare(side))) {
      this.finish();
      return false;
    }
    await this.hooks.navigate(href);
    this.pointer = autoPointer(progress, this.side, this.width, this.height);
    this.baseRadius = autoRadius(progress, this.width);
    this.setPhase('frozen');
    await nextFrame();
    return true;
  }

  release(): void {
    if (this.phase === 'frozen') this.finish();
  }

  dispose(): void {
    cancelAnimationFrame(this.loop);
    this.renderer?.dispose();
    this.renderer = null;
  }

  private setPhase(phase: Phase): void {
    const wasBusy = this.busy;
    this.phase = phase;
    if (wasBusy !== this.busy) this.hooks.onBusyChange?.(this.busy);
  }

  private async ensureRenderer(): Promise<SheetRenderer | null> {
    if (this.renderer) return this.renderer;
    // Once the browser has said no, it says no again: the pages just change from then on.
    if (this.unavailable) return null;
    const canvas = this.hooks.canvas();
    if (!canvas) return null;
    try {
      // three.js and the snapshot library are only fetched here, away from the first load.
      const [{ SheetRenderer: Renderer }, { snapshotElement: snapshot, embeddedFonts }] = await Promise.all([
        import('./sheet-renderer'),
        import('./snapshot'),
      ]);
      this.snapshot = snapshot;
      // Have the fonts read ahead of the first photograph too.
      void embeddedFonts();
      this.renderer ??= new Renderer(canvas);
    } catch (error) {
      console.warn('Page turn: no WebGL, falling back to plain navigation.', error);
      this.unavailable = true;
      return null;
    }
    return this.renderer;
  }

  /** Photograph the page and lay the photograph over it, flat. */
  private async prepare(side: TurnSide): Promise<boolean> {
    const sheet = this.hooks.sheet();
    const canvas = this.hooks.canvas();
    const renderer = await this.ensureRenderer();
    if (!sheet || !canvas || !renderer || !this.snapshot) return false;

    const { width, height } = sheet.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    // The sheet in the screen's own pixels. Its size in CSS pixels is seldom whole on a screen
    // scaled to 125% or 150%, and a photograph or a canvas a pixel short of the page is stretched
    // over it: the page is seen to move as the sheet is laid down.
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);

    let snapshot: HTMLCanvasElement;
    try {
      const startedAt = performance.now();
      snapshot = await this.snapshot(sheet, pixelWidth, pixelHeight, pixelRatio);
      this.lastSnapshotMs = performance.now() - startedAt;
    } catch (error) {
      console.warn('Page turn: could not photograph the page.', error);
      return false;
    }

    this.side = side;
    this.width = width;
    this.height = height;
    this.pointer = cornerOf(side, width, height);
    this.baseRadius = autoRadius(0.5, width);

    renderer.resize(width, height, pixelWidth, pixelHeight);
    renderer.setSnapshot(snapshot);
    this.draw();
    canvas.dataset.active = 'true';
    this.laid = true;
    this.startLoop();
    await nextFrame();
    return true;
  }

  private async playAuto(fromProgress: number): Promise<void> {
    this.setPhase('animating');
    const duration = AUTO_TURN_MS * (1 - fromProgress);
    await this.animate(duration, easeInOut, (t) => {
      const progress = fromProgress + (1 - fromProgress) * t;
      this.pointer = autoPointer(progress, this.side, this.width, this.height);
      this.baseRadius = autoRadius(progress, this.width);
    });
  }

  private animate(duration: number, ease: (t: number) => number, step: (t: number) => void): Promise<void> {
    return new Promise((resolve) => {
      const startedAt = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - startedAt) / duration);
        step(ease(t));
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
  }

  /** Speed of the pointer towards the end of the turn just before it let go, in px/ms. */
  private flickSpeed(): number {
    // A pointer that stopped before letting go is not a flick, however fast it moved earlier.
    const recent = this.dragTrail.filter((sample) => performance.now() - sample.time < FLICK_WINDOW_MS);
    const first = recent[0];
    const last = recent[recent.length - 1];
    if (!first || !last || last.time - first.time < 1) return 0;
    const towardsEnd = this.side === 'forward' ? -1 : 1;
    return ((last.at.x - first.at.x) * towardsEnd) / (last.time - first.time);
  }

  private draw(): void {
    if (!this.renderer) return;
    this.renderer.setCurl(curlFromPointer(this.pointer, this.side, this.width, this.height, this.baseRadius));
    this.renderer.render();
  }

  private startLoop(): void {
    cancelAnimationFrame(this.loop);
    const tick = () => {
      this.draw();
      this.loop = requestAnimationFrame(tick);
    };
    this.loop = requestAnimationFrame(tick);
  }

  private finish(): void {
    cancelAnimationFrame(this.loop);
    const canvas = this.hooks.canvas();
    if (canvas) delete canvas.dataset.active;
    const sheet = this.hooks.sheet();
    if (sheet) delete sheet.dataset.arriving;
    this.renderer?.clear();
    this.laid = false;
    this.setPhase('idle');
  }
}
