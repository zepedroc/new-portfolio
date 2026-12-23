/**
 * What José builds and does outside his jobs. The side missions page shows it, and the chat
 * assistant is told the same, as it is told the jobs from the mission log.
 */

export interface SideMission {
  /** Its place on the page, from 1. */
  number: number;
  name: string;
  kind: 'Project' | 'Open source';
  /** When it began, as the page says it: 'Since Oct 2026'. */
  when: string;
  /**
   * Written as the mission log is: no subject, and never "José" or "he". Where it says
   * `{merged}`, the number of pull requests in `merged` is written: see `sideMissions`.
   */
  summary: string;
  /**
   * The pull requests of `author` merged into `repo`, counted on GitHub when the page is made.
   * `atLeast` is how many there were when this was last written, for when GitHub does not answer.
   */
  merged?: { repo: string; author: string; atLeast: number };
  stack: readonly string[];
  /** Where to see it, each named as José would name it. A project kept private has none. */
  links: ReadonlyArray<{ label: string; href: string }>;
}

export const SIDE_MISSIONS: readonly SideMission[] = [
  {
    number: 1,
    name: 'Left to Solve',
    kind: 'Open source',
    when: 'Since Nov 2026',
    summary:
      'An open catalogue of open mathematical problems, each stated as a Lean 4 theorem with a hole in it for AI agents to fill: a proof checker, not a person, decides what counts. Contributed through agents that take a problem, break it into smaller steps when it will not fall in one go, and send each proof as a pull request for the project to compile and audit. So far, {merged} have been merged: steps of problems about graphs, integer sequences, groups and geometry, some of them posed by Paul Erdős.',
    merged: { repo: 'lefttosolve2/open-math-agents', author: 'zepedroc', atLeast: 36 },
    stack: ['Lean 4', 'Codex'],
    links: [
      { label: 'lefttosolve.com', href: 'https://lefttosolve.com' },
      {
        label: 'My pull requests',
        href: 'https://github.com/lefttosolve2/open-math-agents/pulls?q=is%3Apr+author%3Azepedroc',
      },
    ],
  },
];

export interface Pursuit {
  name: string;
  /**
   * A line about it, written as the summaries are. Dates are given as years, not as "ten years
   * ago", which would go out of date.
   */
  detail: string;
  /**
   * A short clip, under /public, the still shown before it plays, and its width over its height:
   * the clips stand in a row at one height, each as wide as its own shape asks. Null until there
   * is one.
   */
  footage: { src: string; poster: string; ratio: number } | null;
}

/** Time off the ground, and off the keyboard. */
export const PURSUITS: readonly Pursuit[] = [
  {
    name: 'Skydiving',
    detail: 'Two courses at Skydive Maia, around 2016: static line first, then freefall.',
    footage: { src: '/assets/skydiving.mp4', poster: '/assets/skydiving.jpg', ratio: 16 / 9 },
  },
  {
    name: 'Climbing',
    detail: 'On indoor walls, since mid-2025.',
    footage: { src: '/assets/climbing.mp4', poster: '/assets/climbing.jpg', ratio: 1 },
  },
  {
    name: 'Bat handling',
    detail: 'The flying kind. Now and then, as a volunteer.',
    footage: { src: '/assets/bat-handling.mp4', poster: '/assets/bat-handling.jpg', ratio: 368 / 496 },
  },
];
