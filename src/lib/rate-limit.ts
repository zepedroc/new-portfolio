/**
 * How many model calls one visitor may make in a minute, across the chat and the contact drafts.
 * The models are paid from a small monthly credit and limited in requests, for the whole site:
 * without a limit, one script could use them up and leave every other visitor with no answer.
 *
 * The count is kept in the memory of the server instance that answers, so it is a brake on one
 * visitor hammering the site, not an exact quota.
 */
const LIMIT = 10;
const WINDOW_MS = 60_000;
/** Past this many visitors remembered, the ones whose minute is over are forgotten. */
const PRUNE_AT = 1000;

const windows = new Map<string, { count: number; resetAt: number }>();

/** Who is asking: the first address the platform's proxy saw. */
const visitorOf = (req: Request) =>
  req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown';

/** Counts this request, and answers it with a 429 when the visitor is over the limit. */
export function tooManyRequests(req: Request): Response | null {
  const now = Date.now();
  if (windows.size > PRUNE_AT) {
    for (const [visitor, window] of windows) if (window.resetAt <= now) windows.delete(visitor);
  }

  const visitor = visitorOf(req);
  const window = windows.get(visitor);
  if (!window || window.resetAt <= now) {
    windows.set(visitor, { count: 1, resetAt: now + WINDOW_MS });
    return null;
  }
  window.count += 1;
  if (window.count <= LIMIT) return null;

  const retryAfter = Math.ceil((window.resetAt - now) / 1000);
  return Response.json(
    { error: 'Too many requests in a short time. Please try again in a minute.' },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } },
  );
}
