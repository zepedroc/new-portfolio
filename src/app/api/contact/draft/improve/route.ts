import { draftResponse, field, revisionPrompt } from '@/lib/contact-draft';
import { CONTACT_LIMITS } from '@/lib/contact-limits';
import { tooManyRequests } from '@/lib/rate-limit';

/** The visitor's draft, rewritten to their comment. */
export async function POST(req: Request): Promise<Response> {
  const body = await req.json().catch(() => null);
  const draft = field(body?.draft, 'message', CONTACT_LIMITS.message);
  if (!draft.ok) return Response.json({ error: draft.error }, { status: 400 });
  const comment = field(body?.comment, 'revision', CONTACT_LIMITS.comment);
  if (!comment.ok) return Response.json({ error: comment.error }, { status: 400 });

  // Counted only once the request would reach the model.
  const limited = tooManyRequests(req);
  if (limited) return limited;

  return draftResponse(revisionPrompt(draft.value, comment.value), req.signal);
}
