import { MISSIONS, type Mission, durationLabel, monthAt, monthLabel, monthNumber, periodLabel } from '@/data/missions';
import { PURSUITS, type SideMission } from '@/data/side-missions';

/**
 * What the chat assistant is told about José. His jobs are read from the mission log and the
 * years are counted from its dates, so that the assistant and the site cannot disagree and
 * neither goes out of date as the months pass.
 */

/** The month of the first job: where the years of experience are counted from. */
const LIFT_OFF = [...MISSIONS].sort((a, b) => monthNumber(a.start) - monthNumber(b.start))[0]?.start;

/** One job, as the assistant reads it. */
const missionBrief = (mission: Mission, today: string): string =>
  [
    `- Mission ${mission.number}: ${mission.company}${mission.via ? `, contracted through ${mission.via}` : ''}. ` +
      `${mission.role}, ${mission.location}, ${periodLabel(mission.start, mission.end, 'to')} ` +
      `(${durationLabel(mission.start, mission.end ?? today)}). ${mission.summary}`,
    ...mission.highlights.map(
      (highlight) =>
        `  - ${highlight.when ? `${highlight.when}: ` : ''}${highlight.text}.` +
        (highlight.stack ? ` Built with ${highlight.stack.join(', ')}.` : ''),
    ),
    `  - Technologies across the whole job: ${mission.stack.join(', ')}.`,
  ].join('\n');

/**
 * A skill still in use is given the month it was first used in, and its years are counted from
 * there: they grow by themselves. One that was set down keeps the number it stopped at.
 */
const TYPESCRIPT_SINCE = '2020-11';
const LARAVEL_SINCE = '2026-04';

/** Whole years from `since` to `today`; a skill younger than one says so. */
const yearsSince = (since: string, today: string): string => {
  const years = Math.floor((monthNumber(today) - monthNumber(since)) / 12);
  return years > 0 ? String(years) : 'under 1';
};

/**
 * One side mission, as the assistant reads it: numbered only when there are several, as on the
 * page. The page names its links in José's own voice
 * ("My pull requests"), so the assistant is given them as names quoted from the page.
 */
const sideMissionBrief = (side: SideMission, all: readonly SideMission[]): string =>
  `- ${all.length > 1 ? `Side mission ${side.number}: ` : ''}${side.name} (${side.kind.toLowerCase()}, ${side.when.charAt(0).toLowerCase()}${side.when.slice(1)}). ${side.summary} ` +
  `Built with ${side.stack.join(', ')}.` +
  (side.links.length > 0
    ? ` Its links on the page: ${side.links.map((link) => `"${link.label}" (${link.href})`).join(', ')}.`
    : ' It is not public.');

/**
 * @param now The moment of the question: the years and the durations are counted up to it.
 * @param sides The side missions with their live numbers written in: see `sideMissions`.
 */
export function aboutJose(now: Date, sides: readonly SideMission[]): string {
  const today = monthAt(now);
  const years = LIFT_OFF ? Math.floor((monthNumber(today) - monthNumber(LIFT_OFF)) / 12) : 0;

  return `About José Mota (today is ${monthLabel(today)}):
A fullstack developer based in Vila Real, Portugal, with ${years} years of experience in the JavaScript ecosystem. He is comfortable working with React, Node.js, Redux, and TypeScript, and has hands-on experience with technologies like Next.js, NestJS, MongoDB, CSS, SASS, GraphQL, and Tailwind. He is always curious about new frameworks and technologies and is open to remote roles and hybrid opportunities in Porto.

Professional Skills:
- JavaScript (${years} years), ReactJS (${years}), CSS (${years}), NodeJS (7), TypeScript (${yearsSince(TYPESCRIPT_SINCE, today)}), MongoDB (6), Redux (5), SASS (5), NextJS (3), NestJS (3), GraphQL (3), Tailwind (3), SQL (1), Laravel and PHP (${yearsSince(LARAVEL_SINCE, today)}, since ${monthLabel(LARAVEL_SINCE)})

Education:
- Computer Engineering, ISEP, 2015–2018

Languages he speaks:
- Portuguese and English, both well, and a little Spanish

Work Experience, the latest first. Each job is a numbered mission on the experience page:
${MISSIONS.map((mission) => missionBrief(mission, today)).join('\n')}

Side missions, what he builds outside his jobs. They are on the side missions page:
${sides.map((side) => sideMissionBrief(side, sides)).join('\n')}

Interests:
- Artificial Intelligence, Productivity

Off duty, his hobbies. They are on the side missions page, each with a short clip to play:
${PURSUITS.map((pursuit) => `- ${pursuit.name}: ${pursuit.detail}`).join('\n')}

Contact Info:
- Email: zepedrocm@hotmail.com
- LinkedIn: https://www.linkedin.com/in/josé-pedro-mota-7395a6191/
- GitHub: https://github.com/zepedroc
- Twitter/X: https://x.com/JosPedroMota1

Personality:
- Always strives for high-quality, scalable solutions and exceptional user experiences.
- Enjoys cross-functional collaboration and continuous learning.
`;
}
