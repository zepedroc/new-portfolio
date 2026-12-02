import { draftResponse, field, firstDraftPrompt } from '@/lib/contact-draft';

/** A first draft of the visitor's message, from their name and the subject. */
export async function POST(req: Request): Promise<Response> {
  const body = await req.json().catch(() => null);
  const name = field(body?.name, 100);
  const subject = field(body?.subject, 200);
  if (!name || !subject) return Response.json({ error: 'A name and a subject are needed.' }, { status: 400 });

  return draftResponse(firstDraftPrompt(name, subject));
}
