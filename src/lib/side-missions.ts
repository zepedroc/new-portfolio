import { PHASE_PRODUCTION_BUILD } from 'next/constants.js';

import { SIDE_MISSIONS, type SideMission } from '@/data/side-missions';

/** How long a count from GitHub is kept before it is asked for again, in seconds. */
const REFRESH_SECONDS = 3600;

/** Asks GitHub's search, as the owner of `token` when there is one. */
function searchGitHub(query: string, token: string | undefined): Promise<Response> {
  return fetch(`https://api.github.com/search/issues?per_page=1&q=${encodeURIComponent(query)}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    // Kept by Next and asked for again in the background. Only an answer of 200 is kept.
    next: { revalidate: REFRESH_SECONDS },
  });
}

/**
 * How many pull requests of `author` were merged into `repo`, as GitHub's search counts them.
 * Throws when GitHub does not give a number.
 *
 * With a `GITHUB_TOKEN` the question is counted against that account. Without one it is counted
 * against the address it comes from, ten a minute, and a host's addresses are shared with other
 * sites. The token needs no permission at all: the repository is public.
 */
async function mergedPullRequests(repo: string, author: string): Promise<number> {
  const query = `repo:${repo} is:pr is:merged author:${author}`;
  const token = process.env.GITHUB_TOKEN?.trim() || undefined;
  let response = await searchGitHub(query, token);
  // A token that has expired or was revoked is refused with 401. The question needs no token,
  // so it is asked again without one, and an old token is no worse than none.
  if (token && response.status === 401) {
    console.warn('Side missions: GitHub refused GITHUB_TOKEN. It has expired or was revoked.');
    response = await searchGitHub(query, undefined);
  }
  if (!response.ok) throw new Error(`GitHub answered ${response.status} to the count of merged pull requests.`);

  const found: unknown = await response.json();
  const count = typeof found === 'object' && found !== null && 'total_count' in found ? found.total_count : null;
  // A search GitHub gave up on half way says so, and its count is short.
  const whole = typeof found === 'object' && found !== null && 'incomplete_results' in found && found.incomplete_results === false;
  if (typeof count !== 'number' || !whole) throw new Error('GitHub gave no whole count of merged pull requests.');
  return count;
}

/**
 * The side missions, with the numbers that are counted live written into their summaries.
 *
 * @param whenUncounted What to do when GitHub does not answer. 'last-written' writes the number
 *   in the data file. 'fail' throws: a page that Next is making again then stays as it last was,
 *   which is better than a number going back. While the site is being built there is no page to
 *   stay as it was, so the written number is used then whatever is asked.
 */
export async function sideMissions(whenUncounted: 'last-written' | 'fail'): Promise<SideMission[]> {
  const building = process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD;
  const developing = process.env.NODE_ENV !== 'production';

  return Promise.all(
    SIDE_MISSIONS.map(async (side) => {
      if (!side.merged) return side;
      const { repo, author, atLeast } = side.merged;
      let merged = atLeast;
      try {
        // A merged pull request stays merged: a smaller count is a wrong one.
        merged = Math.max(atLeast, await mergedPullRequests(repo, author));
      } catch (error) {
        if (whenUncounted === 'fail' && !building && !developing) throw error;
        console.warn(`Side missions: using the last written count for ${side.name}.`, error);
      }
      return { ...side, summary: side.summary.replace('{merged}', String(merged)) };
    }),
  );
}
