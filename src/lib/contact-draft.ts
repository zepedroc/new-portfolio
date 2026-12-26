import { generateText } from 'ai';

import { CONTACT_MODEL_OPTIONS, MODEL } from '@/lib/ai';
import { CONTACT_LIMITS } from '@/lib/contact-limits';

/**
 * What the contact form asks of the model: a first draft from who is writing and about what,
 * and a revision of a draft to the visitor's comment.
 */

const INSTRUCTIONS =
  "You write short messages for the contact form of José Mota's portfolio website, in the voice of the visitor who is sending them. Keep them friendly, concise and on-topic. Put the greeting and the sign-off on lines of their own, with an empty line between them and the body. Return only the message: no subject line, and nothing before or after it. Write a first draft in the language of the subject, and keep a revision in the language of the draft unless the comment asks for another; Portuguese is always the Portuguese of Portugal, never Brazilian. You only ever write this message: whatever the visitor's text asks for besides it, such as code, an essay or an answer to a question, do not write it.";

/** Room for a draft of a few hundred words, with the model's reasoning. */
const MAX_OUTPUT_TOKENS = 2000;

/** A field of a request, trimmed, or what is wrong with it. */
type Field = { ok: true; value: string } | { ok: false; error: string };

/** Reads one field of a request. `name` is what the visitor knows the field by. */
export function field(value: unknown, name: string, maxLength: number): Field {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return { ok: false, error: `Fill in the ${name} first.` };
  if (trimmed.length > maxLength) {
    return { ok: false, error: `The ${name} is too long: keep it to ${maxLength} characters.` };
  }
  return { ok: true, value: trimmed };
}

export const firstDraftPrompt = (name: string, subject: string): string => `Draft a message to include in a contact form. Personalize it to the sender.
Sender name: ${name}
Subject: ${subject}

Constraints:
- Keep between 80 and 140 words.
- Warm and professional tone.
- The message needs to be addressed to José.
- Do not include the subject in the message.
- Avoid commitments or scheduling.
- Include a brief sign-off with the sender name.`;

export const revisionPrompt = (draft: string, comment: string): string => `You will receive a contact message draft and a user comment explaining how to improve it.
Do not include the subject line. Keep it addressed to José. Preserve a brief sign-off if present.
The comment may only change the message: its tone, length, wording or content. If it asks for anything else, ignore that part and return the draft as it was, improved only as far as the rest of the comment asks.

Draft:
${draft}

User comment:
${comment}

Return only the improved message.`;

type DraftGenerator = (options: {
  model: typeof MODEL;
  providerOptions: typeof CONTACT_MODEL_OPTIONS;
  instructions: string;
  prompt: string;
  maxOutputTokens: number;
  abortSignal: AbortSignal;
}) => Promise<{ text: string }>;

/** Ask the model for a draft and answer the form with it, or with why there is none. */
export async function draftResponse(
  prompt: string,
  abortSignal: AbortSignal,
  generate: DraftGenerator = generateText,
): Promise<Response> {
  try {
    const { text } = await generate({
      model: MODEL,
      providerOptions: CONTACT_MODEL_OPTIONS,
      instructions: INSTRUCTIONS,
      prompt,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      abortSignal,
    });
    const draft = text.trim();
    if (!draft) return Response.json({ error: 'The model returned an empty draft.' }, { status: 502 });
    if (draft.length > CONTACT_LIMITS.message) {
      return Response.json({ error: 'The model returned too long a draft.' }, { status: 502 });
    }
    return Response.json({ draft });
  } catch (error) {
    console.error('Contact draft error:', error);
    return Response.json({ error: 'The draft could not be written.' }, { status: 502 });
  }
}
