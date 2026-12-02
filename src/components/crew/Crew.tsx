'use client';

import { type CSSProperties, useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

const MASK_URL = '/assets/crew-mask.png';
/** How far the canvas reaches beyond the box of this component, so glyphs can be thrown out of it. */
const MARGIN = 220;
/** A press on one of these is a press on the page's controls, not a shove at the crew. */
const CONTROLS = 'a, button, input, textarea, select, label, nav, .page-corner';

/**
 * The astronaut and the dog, made of glyphs, adrift: they turn to the pointer, part where it
 * passes, and scatter when pressed. Falls back to their picture where WebGL is not to be had.
 */
export function Crew({ className }: { className?: string }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    let gone = false;
    let tidy = () => {};

    const begin = async () => {
      // three.js is only fetched here, away from the first load.
      const [{ CrewScene, loadGlyphFont }, { loadCrew }] = await Promise.all([
        import('./crew-scene'),
        import('./crew-model'),
      ]);
      const [model] = await Promise.all([loadCrew(MASK_URL), loadGlyphFont()]);
      if (gone) return;
      if (!model) throw new Error('the mask holds no crew');

      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const scene = new CrewScene(canvas, model, still);

      const fit = () => {
        const { width, height } = stage.getBoundingClientRect();
        if (width > 0 && height > 0) scene.resize(width, height, MARGIN);
      };
      const watcher = new ResizeObserver(fit);
      watcher.observe(stage);
      fit();

      const move = (event: PointerEvent) => scene.pointerAt(event.clientX, event.clientY);
      const leave = () => scene.pointerGone();
      const lift = (event: PointerEvent) => {
        // A finger that lifts is no longer anywhere; a mouse still is.
        if (event.pointerType !== 'mouse') scene.pointerGone();
      };
      const press = (event: PointerEvent) => {
        if (event.button !== 0) return;
        if (event.target instanceof Element && event.target.closest(CONTROLS)) return;
        const box = canvas.getBoundingClientRect();
        const inside =
          event.clientX >= box.left &&
          event.clientX <= box.right &&
          event.clientY >= box.top &&
          event.clientY <= box.bottom;
        if (inside) scene.burst(event.clientX, event.clientY);
      };

      window.addEventListener('pointermove', move, { passive: true });
      window.addEventListener('pointerdown', press, { passive: true });
      window.addEventListener('pointerup', lift, { passive: true });
      window.addEventListener('pointercancel', leave, { passive: true });
      document.documentElement.addEventListener('pointerleave', leave);
      scene.start();

      tidy = () => {
        watcher.disconnect();
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerdown', press);
        window.removeEventListener('pointerup', lift);
        window.removeEventListener('pointercancel', leave);
        document.documentElement.removeEventListener('pointerleave', leave);
        scene.dispose();
      };
    };

    begin().catch((error: unknown) => {
      console.warn('Crew: no WebGL, showing the picture instead.', error);
      if (!gone) setFailed(true);
    });

    return () => {
      gone = true;
      tidy();
    };
  }, []);

  return (
    <div
      ref={stageRef}
      role="img"
      aria-label="An astronaut and a dog, drawn in characters"
      className={cn('crew-stage', className)}
      style={{ '--crew-margin': `${MARGIN}px` } as CSSProperties}
    >
      {failed ? (
        <img src="/assets/astro.png" alt="" className="h-full w-full object-contain" />
      ) : (
        <canvas ref={canvasRef} className="crew-canvas" aria-hidden="true" />
      )}
    </div>
  );
}
