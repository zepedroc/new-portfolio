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
