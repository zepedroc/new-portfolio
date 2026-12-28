import { type Page, expect, test } from '@playwright/test';

/** A turn takes about a second, but many times that on a machine that draws with no graphics card. */
const TURN_TIMEOUT_MS = 30_000;

const messageOf = (page: Page) => page.getByLabel('Message', { exact: true });
const putBackOf = (page: Page) => page.getByRole('button', { name: 'Put your message back' });

async function fillIn(page: Page, message: string) {
  await page.getByPlaceholder('Your name').fill('Example Visitor');
  await page.getByPlaceholder('your.email@example.com').fill('visitor@example.com');
  await page.getByPlaceholder('What is this about?').fill('Project enquiry');
  await messageOf(page).fill(message);
}

test('what the visitor wrote can be put back after a draft and its revisions', async ({ page }) => {
  await page.route('**/api/contact/draft', (route) => route.fulfill({ json: { draft: 'A draft' } }));
  await page.route('**/api/contact/draft/improve', (route) => route.fulfill({ json: { draft: 'A revision' } }));
  await page.goto('/contact');
  await fillIn(page, 'My own message');
  await page.getByRole('button', { name: 'Draft with AI' }).click();
  await expect(messageOf(page)).toHaveValue('A draft');

  // Changed by hand, the draft has words of the visitor's too: they come back first.
  await messageOf(page).fill('A draft, and more');
  await page.getByLabel('Revise the draft').first().fill('shorter');
  await page.getByRole('button', { name: 'Revise the draft' }).click();
  await expect(messageOf(page)).toHaveValue('A revision');
  await putBackOf(page).click();
  await expect(messageOf(page)).toHaveValue('A draft, and more');
  await putBackOf(page).click();
  await expect(messageOf(page)).toHaveValue('My own message');
  await expect(putBackOf(page)).toHaveCount(0);
});

test('the form is as it was left when the visitor comes back to it', async ({ page }) => {
  await page.goto('/contact');
  await fillIn(page, 'Half a message');
  for (const href of ['/chat', '/contact']) {
    await page.locator(`.site-nav-pages a[href="${href}"]`).click();
    await expect(page.locator('.site-nav-pages [aria-current="page"]')).toHaveAttribute('href', href, {
      timeout: TURN_TIMEOUT_MS,
    });
    await expect(page.locator('html[data-turning="true"]')).toHaveCount(0, { timeout: TURN_TIMEOUT_MS });
  }
  await expect(page.getByPlaceholder('Your name')).toHaveValue('Example Visitor');
  await expect(page.getByPlaceholder('your.email@example.com')).toHaveValue('visitor@example.com');
  await expect(page.getByPlaceholder('What is this about?')).toHaveValue('Project enquiry');
  await expect(messageOf(page)).toHaveValue('Half a message');
});

test('a message that goes does not hide the next one, written by the chat meanwhile', async ({ page }) => {
  let answer = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route('https://formspree.io/**', async (route) => {
    await answered;
    await route.fulfill({ json: { ok: true } });
  });
  const input = { say: 'It is written.', subject: 'The next one', message: 'The next message' };
  const chunks = [
    { type: 'start' },
    { type: 'tool-input-available', toolCallId: '1', toolName: 'draft_message', input },
    { type: 'finish' },
  ];
  await page.route('**/api/chat', (route) =>
    route.fulfill({
      headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
      body: `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('')}data: [DONE]\n\n`,
    }),
  );
  await page.goto('/contact');
  await fillIn(page, 'The first message');
  await page.getByRole('button', { name: 'Send transmission' }).click();
  await expect(page.getByRole('button', { name: 'Transmitting' })).toBeVisible();

  await page.locator('.site-nav-pages a[href="/chat"]').click();
  await page.getByLabel('Your message').fill('Write to him', { timeout: TURN_TIMEOUT_MS });
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.locator('html[data-turning="true"]')).toHaveCount(0, { timeout: TURN_TIMEOUT_MS });
  await page.getByRole('link', { name: 'Open Contact with the draft' }).click();
  await expect(messageOf(page)).toHaveValue('The next message', { timeout: TURN_TIMEOUT_MS });
  await expect(page.getByRole('button', { name: 'Transmitting' })).toBeVisible();

  answer();
  await expect(page.getByRole('status').filter({ hasText: 'Your earlier message was sent.' })).toBeVisible();
  await expect(messageOf(page)).toHaveValue('The next message');
  await expect(messageOf(page)).toBeEditable();
  await expect(page.getByText('Thank you')).toHaveCount(0);
  await expect(putBackOf(page)).toHaveCount(0);
});

test('a message of nothing but spaces is not sent', async ({ page }) => {
  const sent: string[] = [];
  await page.route('https://formspree.io/**', (route) => {
    sent.push(route.request().url());
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto('/contact');
  await fillIn(page, '   ');
  await page.getByRole('button', { name: 'Send transmission' }).click();

  // The browser asks for it, as it does for a field left empty.
  await expect(messageOf(page)).toBeFocused();
  await expect(messageOf(page)).toHaveValue('');
  await expect(page.getByPlaceholder('Your name')).toHaveValue('Example Visitor');
  expect(sent).toEqual([]);
});
