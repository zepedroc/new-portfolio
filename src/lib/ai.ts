/**
 * The model behind the chat and the contact drafts. The AI SDK reaches a model given by name
 * through the Vercel AI Gateway, which asks for AI_GATEWAY_API_KEY anywhere but on Vercel.
 */
export const MODEL = 'reflection/beam-contributor';

/**
 * Sent with every call. A free model answers only a few requests a minute, so the gateway is
 * given a second one to turn to when the first is over its limit.
 */
export const MODEL_OPTIONS = { gateway: { models: ['nvidia/nemotron-3.5-lightning-free'] } };
