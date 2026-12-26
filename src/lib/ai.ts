/**
 * The model behind the chat and the contact drafts. The AI SDK reaches a model given by name
 * through the Vercel AI Gateway, which asks for AI_GATEWAY_API_KEY anywhere but on Vercel.
 */
export const MODEL = 'meta/muse-ember';

/**
 * Sent with every call. `models` is what the gateway turns to when the first model cannot answer.
 * `disallowPromptTraining` keeps what visitors write away from anyone who would train on it: the
 * gateway refuses such a provider, for the reserve too. Both models are paid from the credit
 * Vercel gives each month, and each takes only five requests a minute from the whole site. When
 * neither can answer there is no reply, but the contact form still sends what the visitor writes.
 */
export const MODEL_OPTIONS = { gateway: { models: ['mistral/mistral-5-nano'], disallowPromptTraining: true } };

/**
 * How hard the model thinks before it answers. Left to itself it spends most of an answer's tokens
 * on thinking, and now and then all of them. What it is asked here needs little.
 */
export const REASONING = 'low';

/**
 * The most tokens one answer may take, the thinking included. An answer takes a few hundred, and a
 * draft about a thousand: the rest is room for the odd one that takes more. An answer cut short in
 * the thinking comes back empty.
 */
export const MAX_OUTPUT_TOKENS = 4000;
