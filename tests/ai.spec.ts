import { type Page, expect, test } from '@playwright/test';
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

let visitors = 0;

/** A request from a visitor not seen before: one visitor may only make so many in a minute. */
const post = (body: unknown) =>
  new Request('http://localhost/', {
    method: 'POST',
    headers: { 'x-forwarded-for': `visitor-${(visitors += 1)}` },
    body: JSON.stringify(body),
  });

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

  test(`a ${name} cut short is answered with an error`, async () => {
    standIn(
      new MockLanguageModelV4({
        doGenerate: {
          content: [{ type: 'text', text: 'Hello José, I am writing to' }],
          finishReason: { unified: 'length', raw: undefined },
          usage,
          warnings: [],
        },
      }),
    );
    const response = await route(post(body));

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'The model did not finish the draft.' });
  });
}

type StreamPart =
  Awaited<ReturnType<MockLanguageModelV4['doStream']>>['stream'] extends ReadableStream<infer Part> ? Part : never;

/**
 * Asks the chat a question, after what was said `before`, that the stand-in answers with `parts`:
 * what was asked, and the page's stream.
 */
async function askChat(parts: StreamPart[], before: object[] = []) {
  // The chat counts pull requests on GitHub. With no answer it uses the number written in the data.
  globalThis.fetch = async () => new Response(null, { status: 503 });
  const stream = new ReadableStream<StreamPart>({
    start(controller) {
      controller.enqueue({ type: 'stream-start', warnings: [] });
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
  const model = standIn(new MockLanguageModelV4({ doStream: { stream } }));
  const response = await chat(
    post({ messages: [...before, { id: '1',role: 'user', parts: [{ type: 'text', text: 'What does José do?' }] }] }),
  );
  expect(response.status).toBe(200);
  return { model, reply: await response.text() };
}

test('the chat is asked only of models that do not train on it', async () => {
  const { model, reply } = await askChat([
    { type: 'text-start', id: '1' },
    { type: 'text-delta', id: '1', delta: 'He is a developer.' },
    { type: 'text-end', id: '1' },
    { type: 'finish', finishReason, usage },
  ]);

  expect(reply).toContain('He is a developer.');
  expect(reply).not.toContain('"type":"error"');
  expect(model.doStreamCalls.map((call) => call.providerOptions?.gateway)).toEqual([NO_TRAINING]);
});

test('an answer of the chat that is only a link is not an error', async () => {
  const input = JSON.stringify({ say: 'The link below shows it.', page: 'experience', mission: 0 });
  const { reply } = await askChat([
    { type: 'tool-call', toolCallId: '1', toolName: 'link_to_page', input },
    { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage },
  ]);

  expect(reply).toContain('"type":"tool-input-available"');
  expect(reply).not.toContain('"type":"error"');
});

test('an empty answer of the chat is an error', async () => {
  // What a model gives when the thinking takes every token it may use.
  const { reply } = await askChat([
    { type: 'reasoning-start', id: '1' },
    { type: 'reasoning-delta', id: '1', delta: 'Let me think.' },
    { type: 'reasoning-end', id: '1' },
    { type: 'finish', finishReason: { unified: 'length', raw: undefined }, usage },
  ]);

  expect(reply).toContain('"type":"error"');
  expect(reply).not.toContain('"type":"finish"');
  expect(reply).not.toContain('Let me think.');
});

/** Calls that no link can be made of. */
const BAD_CALLS = [
  { toolName: 'link_to_page', input: '{}' },
  { toolName: 'link_to_page', input: '{"say":"The link below shows it.","page":"nowhere","mission":0}' },
  { toolName: 'link_to_page', input: '{"say":"The link below' },
  { toolName: 'draft_message', input: '{"say":"The message is written.","subject":"Hello","message":" "}' },
];

for (const { toolName, input } of BAD_CALLS) {
  test(`a call of ${toolName} with ${input} is not an answer`, async () => {
    const call: StreamPart = { type: 'tool-call', toolCallId: '1', toolName, input };
    const finish: StreamPart = { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage };
    const alone = await askChat([call, finish]);
    expect(alone.reply).not.toContain('"type":"tool-input-available"');
    expect(alone.reply).toContain('"type":"error"');

    // Words that came with it are an answer still.
    const spoken = await askChat([
      { type: 'text-start', id: '1' },
      { type: 'text-delta', id: '1', delta: 'He is a developer.' },
      { type: 'text-end', id: '1' },
      call,
      finish,
    ]);
    expect(spoken.reply).toContain('He is a developer.');
    expect(spoken.reply).not.toContain('"type":"error"');
  });
}

test('a conversation with a refused call in it goes on', async () => {
  const { model, reply } = await askChat(
    [
      { type: 'text-start', id: '1' },
      { type: 'text-delta', id: '1', delta: 'He is a developer.' },
      { type: 'text-end', id: '1' },
      { type: 'finish', finishReason, usage },
    ],
    [
      { id: 'a', role: 'user', parts: [{ type: 'text', text: 'Show me his work' }] },
      {
        id: 'b',
        role: 'assistant',
        parts: [
          { type: 'text', text: 'Here it is.' },
          { type: 'tool-link_to_page', toolCallId: '1', state: 'output-error', input: { page: 'nowhere' }, errorText: 'Refused.' },
        ],
      },
    ],
  );
  expect(reply).toContain('He is a developer.');
  expect(model.doStreamCalls).toHaveLength(1);
});

/** Answers every question asked on the page with `chunks`, and notes what was sent. */
async function answerOnThePage(page: Page, chunks: object[]): Promise<string[]> {
  const asked: string[] = [];
  await page.route('**/api/chat', (route) => {
    asked.push(route.request().postData() ?? '');
    return route.fulfill({
      headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
      body: `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('')}data: [DONE]\n\n`,
    });
  });
  return asked;
}

test('a line about a link does not stay without the link', async ({ page }) => {
  const input = { say: 'The link below shows it.', page: 'nowhere' };
  await answerOnThePage(page, [
    { type: 'start' },
    { type: 'start-step' },
    { type: 'tool-input-start', toolCallId: '1', toolName: 'link_to_page' },
    { type: 'tool-input-delta', toolCallId: '1', inputTextDelta: JSON.stringify(input) },
    { type: 'tool-input-error', toolCallId: '1', toolName: 'link_to_page', input, errorText: 'Refused.', dynamic: true },
    { type: 'finish-step' },
    { type: 'error', errorText: 'Empty.' },
  ]);
  await page.goto('/chat');
  await page.getByLabel('Your message').fill('Show me his work');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const transcript = page.locator('.transcript');
  await expect(transcript.getByRole('alert')).toContainText('The signal was lost');
  await expect(transcript).not.toContainText('The link below');
  // The greeting and the question: no entry for the answer that never was.
  await expect(transcript.locator('.transcript-entry')).toHaveCount(2);
});

test('a question is shown as it was typed, and an answer as Markdown', async ({ page }) => {
  await answerOnThePage(page, [
    { type: 'start' },
    { type: 'text-start', id: '1' },
    { type: 'text-delta', id: '1', delta: 'He has **several** years of it.' },
    { type: 'text-end', id: '1' },
    { type: 'finish' },
  ]);
  await page.goto('/chat');
  const question = '1986. How many # of years with __init__?';
  await page.getByLabel('Your message').fill(question);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.locator('[data-from="visitor"] .transcript-text')).toHaveText(question);
  await expect(page.locator('[data-from="control"] strong')).toHaveText('several');
});

test('the chat says when no answer came back, and the question can be asked again', async ({ page }) => {
  const asked = await answerOnThePage(page, [
    { type: 'start' },
    { type: 'start-step' },
    { type: 'finish-step' },
    { type: 'error', errorText: 'Empty.' },
  ]);
  await page.goto('/chat');
  const lost = page.locator('.transcript').getByRole('alert');
  for (const question of ['First question', 'Second question']) {
    await page.getByLabel('Your message').fill(question);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.locator('.transcript')).toContainText(question);
    await expect(lost).toContainText('The signal was lost');
  }

  // The question that got no answer is not sent again with the next one.
  expect(asked).toHaveLength(2);
  expect(asked[1]).not.toContain('First question');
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
