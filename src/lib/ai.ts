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
