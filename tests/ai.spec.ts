import { expect, test } from '@playwright/test';
import { MockLanguageModelV4, MockProviderV4 } from 'ai/test';

import { POST as chat } from '../src/app/api/chat/route';
import { POST as firstDraft } from '../src/app/api/contact/draft/route';
import { POST as revision } from '../src/app/api/contact/draft/improve/route';
import { MODEL } from '../src/lib/ai';

/** What every call must ask of the gateway: no answer from anyone who trains on what visitors write. */
const NO_TRAINING = { models: ['mistral/mistral-5-nano'], disallowPromptTraining: true };

const finishReason = { unified: 'stop' as const, raw: undefined };
const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};

/** Puts `model` in the gateway's place. It is known by the site's model name and no other. */
function standIn(model: MockLanguageModelV4): MockLanguageModelV4 {
  globalThis.AI_SDK_DEFAULT_PROVIDER = new MockProviderV4({ languageModels: { [MODEL]: model } });
  return model;
}

const post = (body: unknown) => new Request('http://localhost/', { method: 'POST', body: JSON.stringify(body) });

const realFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.AI_SDK_DEFAULT_PROVIDER = undefined;
  globalThis.fetch = realFetch;
});

const drafts = [
  { name: 'first draft', route: firstDraft, body: { name: 'Example Visitor', subject: 'Project enquiry' } },
  { name: 'revision', route: revision, body: { draft: 'Hello José, I have a project.', comment: 'Make it shorter' } },
];

for (const { name, route, body } of drafts) {
  test(`the ${name} is asked only of models that do not train on it`, async () => {
    const model = standIn(
      new MockLanguageModelV4({
        doGenerate: { content: [{ type: 'text', text: '  Hello José.  ' }], finishReason, usage, warnings: [] },
      }),
    );
    const response = await route(post(body));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ draft: 'Hello José.' });
    expect(model.doGenerateCalls.map((call) => call.providerOptions?.gateway)).toEqual([NO_TRAINING]);
  });
}

test('the chat is asked only of models that do not train on it', async () => {
  // The chat counts pull requests on GitHub. With no answer it uses the number written in the data.
  globalThis.fetch = async () => new Response(null, { status: 503 });
  const model = standIn(
    new MockLanguageModelV4({
      doStream: {
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: 'stream-start', warnings: [] });
            controller.enqueue({ type: 'text-start', id: '1' });
            controller.enqueue({ type: 'text-delta', id: '1', delta: 'He is a developer.' });
            controller.enqueue({ type: 'text-end', id: '1' });
            controller.enqueue({ type: 'finish', finishReason, usage });
            controller.close();
          },
        }),
      },
    }),
  );
  const response = await chat(
    post({ messages: [{ id: '1', role: 'user', parts: [{ type: 'text', text: 'What does José do?' }] }] }),
  );

  expect(response.status).toBe(200);
  expect(await response.text()).toContain('He is a developer.');
  expect(model.doStreamCalls.map((call) => call.providerOptions?.gateway)).toEqual([NO_TRAINING]);
});

test('a draft no model can write is answered with an error', async () => {
  standIn(
    new MockLanguageModelV4({
      doGenerate: async () => {
        throw new Error('No provider that disallows prompt training is available.');
      },
    }),
  );
  const response = await firstDraft(post(drafts[0]!.body));

  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: 'The draft could not be written.' });
});

test('the contact form still works when no draft can be written', async ({ page }) => {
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
