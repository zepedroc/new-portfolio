import { draftResponse, field, firstDraftPrompt } from '@/lib/contact-draft';
import { CONTACT_LIMITS } from '@/lib/contact-limits';
import { tooManyRequests } from '@/lib/rate-limit';

/** A first draft of the visitor's message, from their name and the subject. */
export async function POST(req: Request): Promise<Response> {
  const body = await req.json().catch(() => null);
  const name = field(body?.name, 'name', CONTACT_LIMITS.name);
  if (!name.ok) return Response.json({ error: name.error }, { status: 400 });
  const subject = field(body?.subject, 'subject', CONTACT_LIMITS.subject);
  if (!subject.ok) return Response.json({ error: subject.error }, { status: 400 });

  // Counted only once the request would reach the model.
  const limited = tooManyRequests(req);
  if (limited) return limited;

  return draftResponse(firstDraftPrompt(name.value, subject.value), req.signal);
}
