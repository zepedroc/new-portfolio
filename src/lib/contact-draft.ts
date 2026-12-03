import { generateText } from 'ai';

import { MODEL, MODEL_OPTIONS } from '@/lib/ai';

/**
 * What the contact form asks of the model: a first draft from who is writing and about what,
 * and a revision of a draft to the visitor's comment.
 */

const INSTRUCTIONS =
  "You write short messages for the contact form of José Mota's portfolio website, in the voice of the visitor who is sending them. Keep them friendly, concise and on-topic. Put the greeting and the sign-off on lines of their own, with an empty line between them and the body. Return only the message: no subject line, and nothing before or after it.";

/**
 * The longest message the form works with. A draft is never handed back longer than this, so
 * that whatever was written here can also be sent back to be revised.
 */
export const DRAFT_MAX_LENGTH = 5000;

/** A field of a request, trimmed, or null when it is missing, empty or longer than allowed. */
export function field(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : null;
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

Draft:
${draft}

User comment:
${comment}

Return only the improved message.`;

/** Ask the model for a draft and answer the form with it, or with why there is none. */
export async function draftResponse(prompt: string): Promise<Response> {
  try {
    const { text } = await generateText({ model: MODEL, providerOptions: MODEL_OPTIONS, instructions: INSTRUCTIONS, prompt });
    const draft = text.trim();
    if (!draft) return Response.json({ error: 'The model returned an empty draft.' }, { status: 502 });
    if (draft.length > DRAFT_MAX_LENGTH) return Response.json({ error: 'The model returned too long a draft.' }, { status: 502 });
    return Response.json({ draft });
  } catch (error) {
    console.error('Contact draft error:', error);
    return Response.json({ error: 'The draft could not be written.' }, { status: 502 });
  }
}
