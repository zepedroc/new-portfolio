import { expect, test } from '@playwright/test';

import { draftResponse, firstDraftPrompt, revisionPrompt } from '../src/lib/contact-draft';

const prompts = [
  { name: 'first draft', prompt: firstDraftPrompt('Example Visitor', 'Project enquiry') },
  { name: 'revision', prompt: revisionPrompt('Hello José, I would like to discuss a project.', 'Make it shorter') },
];

for (const { name, prompt } of prompts) {
  test(`${name} excludes training-enabled fallback models`, async () => {
    const signal = new AbortController().signal;
    let calls = 0;
    const response = await draftResponse(prompt, signal, async (options) => {
      calls += 1;
      expect(options.model).toBe('meta/muse-ember');
      expect(options.providerOptions.gateway).toEqual({
        models: ['mistral/mistral-5-nano'],
        disallowPromptTraining: true,
      });
      expect(options.prompt).toBe(prompt);
      expect(options.abortSignal).toBe(signal);
      return { text: '  Hello José.  ' };
    });

    expect(calls).toBe(1);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ draft: 'Hello José.' });
  });
}

test('contact drafting fails closed if compliant models cannot answer', async () => {
  const response = await draftResponse(prompts[0].prompt, new AbortController().signal, async () => {
    throw new Error('No compliant provider available');
  });

  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: 'The draft could not be written.' });
});

test('manual contact remains available when AI drafting fails', async ({ page }) => {
  await page.route('**/api/contact/draft', (route) =>
    route.fulfill({ status: 502, json: { error: 'The draft could not be written.' } }),
  );
  await page.goto('/contact');
  await page.getByPlaceholder('Your name').fill('Example Visitor');
  await page.getByPlaceholder('your.email@example.com').fill('visitor@example.com');
  await page.getByPlaceholder('What is this about?').fill('Project enquiry');
  const message = page.getByLabel('Message', { exact: true });
  await message.fill('My own message');
  await page.getByRole('button', { name: 'Draft with AI' }).click();
  await expect(page.locator('form.transmission').getByRole('alert')).toHaveText(
    'A draft could not be written just now. Please try again.',
  );
  await expect(message).toHaveValue('My own message');
  await expect(message).toBeEditable();
  await expect(page.getByRole('button', { name: 'Send transmission' })).toBeEnabled();
});
