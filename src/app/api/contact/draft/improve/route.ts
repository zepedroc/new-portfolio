import { DRAFT_MAX_LENGTH, draftResponse, field, revisionPrompt } from '@/lib/contact-draft';

/** The visitor's draft, rewritten to their comment. */
export async function POST(req: Request): Promise<Response> {
  const body = await req.json().catch(() => null);
  const draft = field(body?.draft, DRAFT_MAX_LENGTH);
  const comment = field(body?.comment, 500);
  if (!draft || !comment) return Response.json({ error: 'A draft and a comment are needed.' }, { status: 400 });

  return draftResponse(revisionPrompt(draft, comment));
}
