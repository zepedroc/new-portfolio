'use client';

import { useEffect } from 'react';

/** Once for each time the site is loaded, however many times this is mounted. */
let greeted = false;

/**
 * Leaves a greeting in the browser's console for whoever opens it. Draws nothing on the page,
 * and waits for the browser to have a moment: nobody is waiting for it.
 */
export function ServiceHatch() {
  useEffect(() => {
    if (greeted) return;
    greeted = true;
    const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 400));
    idle(() => {
      import('./greeting')
        .then(({ greet }) => greet())
        // A greeting that fails must not be what the console shows instead.
        .catch(() => {});
    });
  }, []);

  return null;
}
