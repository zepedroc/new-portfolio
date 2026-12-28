import { type Page, expect, test } from '@playwright/test';

import { contactSent, contactSession, openContact, updateContact } from '../src/components/contact/session';
import { leaveForArrival } from '../src/lib/mission-control';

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

// Not on the page: a site built without a form code, as for these tests, sends nothing.
test('a message that goes does not hide the next one, written by the chat meanwhile', () => {
  const first = { name: 'Example Visitor', email: 'visitor@example.com', subject: 'Project enquiry', message: 'The first' };
  updateContact({ form: first, busy: 'sending' });
  leaveForArrival({ subject: 'The next one', message: 'The next message' });
  openContact();
  contactSent(first);

  const { form, sent, busy, replaced, notice } = contactSession();
  expect(form).toEqual({ ...first, subject: 'The next one', message: 'The next message' });
  // The page shows its thanks in the place of the form whenever there is someone to thank.
  expect(sent).toBeNull();
  expect(busy).toBeNull();
  expect(replaced).toEqual([]);
  expect(notice?.text).toContain('Your earlier message was sent.');

  // With no next one, the thanks come and the form is empty again.
  contactSent(form);
  expect(contactSession().sent).toEqual({ name: first.name, email: first.email });
  expect(contactSession().form.message).toBe('');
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
