/**
 * The model behind the chat and the contact drafts. The AI SDK reaches a model given by name
 * through the Vercel AI Gateway, which asks for AI_GATEWAY_API_KEY anywhere but on Vercel.
 */
export const MODEL = 'meta/muse-ember';

/**
 * Sent with chat calls: the models the gateway turns to, in this order, when the one before
 * cannot answer. Each one takes only five requests a minute from the whole site. The first two are
 * paid from the credit Vercel gives each month, and do not train on what visitors write. The last
 * is free, but its maker may train on what it is sent: keep it last.
 */
export const MODEL_OPTIONS = { gateway: { models: ['mistral/mistral-5-nano', 'reflection/beam-contributor'] } };

/** Contact drafts may contain personal information: never fall back to a training-enabled model. */
export const CONTACT_MODEL_OPTIONS = {
  gateway: { models: ['mistral/mistral-5-nano'], disallowPromptTraining: true },
};
