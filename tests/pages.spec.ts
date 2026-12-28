import { type Page, expect, test } from '@playwright/test';

import { PAGES } from '../src/components/page-turn/context';

/** Vercel's visitor count is only served by Vercel: anywhere else its script is not found. */
const ONLY_ON_VERCEL = '/_vercel/';

/** A turn takes about a second, but many times that on a machine that draws with no graphics card. */
const TURN_TIMEOUT_MS = 30_000;

/** Notes what goes wrong on the page from now on: errors thrown, and errors in the console. */
function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    const about = `${message.text()} ${message.location().url}`;
    if (message.type() === 'error' && !about.includes(ONLY_ON_VERCEL)) errors.push(about);
  });
  return errors;
}

const titleOf = (name: string) => (name === 'Home' ? 'José Mota' : `${name} · José Mota`);

for (const { href, name } of PAGES) {
  test(`${name} opens`, async ({ page }) => {
    const errors = errorsOf(page);
    const response = await page.goto(href);

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(titleOf(name));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.site-nav-pages [aria-current="page"]')).toHaveAttribute('href', href);
    expect(errors).toEqual([]);
  });
}

test('the astronaut and the dog are drawn', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.text().startsWith('Crew:')) warnings.push(message.text());
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  // Where they cannot be drawn, a picture takes the place of the canvas, and the console says so.
  await expect(page.locator('.crew-canvas')).toBeVisible();
  expect(warnings).toEqual([]);
});

test('the keys that scroll do so before anything on the page has the focus', async ({ page }) => {
  await page.goto('/experience');
  const scrollTop = () => page.locator('.page-sheet-scroll').evaluate((scroller) => scroller.scrollTop);
  for (const key of ['PageDown', 'Space', 'ArrowDown', 'End']) {
    const before = await scrollTop();
    await page.keyboard.press(key);
    await expect.poll(scrollTop).toBeGreaterThan(before);
  }
  await page.keyboard.press('Home');
  await expect.poll(scrollTop).toBe(0);
});

test('the timeline stays within a phone whatever the month', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (let month = 1; month <= 12; month++) {
    await page.clock.setFixedTime(new Date(Date.UTC(2027, month - 1, 10)));
    await page.goto('/experience');
    const beyond = await page
      .locator('.page-sheet-scroll')
      .evaluate((scroller) => scroller.scrollWidth - scroller.clientWidth);
    expect(beyond, `month ${month}`).toBe(0);
  }
});

test('the bars of the timeline are drawn in a contrast theme', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/experience');
  const { ground, bars } = await page.locator('.trajectory').evaluate((line) => {
    // Without the opacity, which the theme leaves as it was: white on white is no bar.
    const colour = (style: CSSStyleDeclaration) => style.backgroundColor.match(/\d+/g)?.slice(0, 3).join();
    return {
      ground: colour(getComputedStyle(document.body)),
      bars: Array.from(line.querySelectorAll('.trajectory-leg'), (leg) => colour(getComputedStyle(leg, '::after'))),
    };
  });
  expect(bars.length).toBeGreaterThan(0);
  expect(bars).not.toContain(ground);
});

test('a clip that could not be loaded is asked for again at the next press', async ({ page }) => {
  let asked = 0;
  await page.route('**/*.mp4', (route) => {
    asked += 1;
    return route.abort();
  });
  await page.goto('/side-missions');
  const clip = page.locator('button.footage').first();
  for (const times of [1, 2]) {
    await clip.click();
    await expect.poll(() => asked).toBe(times);
    await expect(clip.locator('video')).not.toHaveAttribute('src');
  }
});

test('zoomed in, a finger moves the view and does not turn the page', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const devtools = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...fingers: number[]) =>
    devtools.send('Input.dispatchTouchEvent', { type, touchPoints: fingers.map((x, id) => ({ x, y: 640, id })) });
  const swipe = async (from: number, to: number) => {
    await touch('touchStart', from);
    for (let step = 1; step <= 16; step += 1) {
      await touch('touchMove', from + ((to - from) * step) / 16);
      await page.waitForTimeout(14);
    }
    await touch('touchEnd');
  };
  const swipeLeft = () => swipe(330, 90);
  const viewLeft = () => page.evaluate(() => window.visualViewport?.pageLeft ?? 0);

  for (const href of ['/experience', '/chat']) {
    await page.goto(href);
    // A turn begun by mistake may be given up again, and leave the address as it was.
    const turnBegun = page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const watch = new MutationObserver(() => resolve(true));
          watch.observe(document.documentElement, { attributeFilter: ['data-turning'] });
          setTimeout(() => resolve(false), 2500);
        }),
    );

    // The fingers of the pinch go sideways too, and the first is down before the second.
    await touch('touchStart', 145);
    await touch('touchStart', 145, 245);
    for (let step = 1; step <= 16; step += 1) {
      await touch('touchMove', 145 - step * 3, 245 + step * 3);
      await page.waitForTimeout(20);
    }
    await touch('touchEnd');
    await expect(page.locator('html[data-zoomed]')).toHaveCount(1);
    expect(await turnBegun).toBe(false);
    await expect(page).toHaveURL(href);

    await devtools.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
    await swipeLeft();
    await expect.poll(viewLeft).toBeGreaterThan(50);
    await swipe(60, 330);
    await expect.poll(viewLeft).toBe(0);
    // On past the edge Chrome would go back in the history. The browser of these tests has no such
    // gesture, so what is looked at are the rules that stop it.
    const sheet = page.locator('.page-sheet-scroll:not([data-hidden="true"])');
    await expect(page.locator('html[data-zoomed="left"]')).toHaveCount(1);
    await expect(sheet).toHaveCSS('touch-action', 'pan-right pan-y pinch-zoom');
    await expect(sheet).toHaveCSS('overscroll-behavior-x', 'auto');
    await expect(page.locator('html[data-turning="true"]')).toHaveCount(0);
    await expect(page).toHaveURL(href);
    await devtools.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
    await expect(page.locator('html[data-zoomed]')).toHaveCount(0);
  }

  // At its own size again, the same finger turns the page.
  await swipeLeft();
  await expect(page).toHaveURL('/contact', { timeout: TURN_TIMEOUT_MS });
  await context.close();
});

PAGES.slice(1).forEach(({ href, name }, index) => {
  const from = PAGES[index]!;
  test(`${from.name} turns to ${name}`, async ({ page }) => {
    const errors = errorsOf(page);
    await page.goto(from.href);
    await page.locator(`.site-nav-pages a[href="${href}"]`).click();

    await expect(page.locator('html[data-turning="true"]')).toHaveCount(1);
    await expect(page.locator('html[data-turning="true"]')).toHaveCount(0, { timeout: TURN_TIMEOUT_MS });
    // The page left behind is gone once the turn ends, and one heading is on the screen.
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page).toHaveTitle(titleOf(name));
    await expect(page.locator('.site-nav-pages [aria-current="page"]')).toHaveAttribute('href', href);
    expect(errors).toEqual([]);
  });
});
