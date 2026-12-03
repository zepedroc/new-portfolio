import { MISSIONS, type Mission, durationLabel, monthLabel, monthNumber } from '@/data/missions';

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
      `${mission.role}, ${mission.location}, ${monthLabel(mission.start)} to ${mission.end ? monthLabel(mission.end) : 'now'} ` +
      `(${durationLabel(mission.start, mission.end ?? today)}). ${mission.summary}`,
    ...mission.highlights.map(
      (highlight) =>
        `  - ${highlight.when ? `${highlight.when}: ` : ''}${highlight.text}.` +
        (highlight.stack ? ` Built with ${highlight.stack.join(', ')}.` : ''),
    ),
    `  - Technologies across the whole job: ${mission.stack.join(', ')}.`,
  ].join('\n');

/** @param now The moment of the question: the years and the durations are counted up to it. */
export function aboutJose(now: Date): string {
  const today = now.toISOString().slice(0, 7);
  const years = LIFT_OFF ? Math.floor((monthNumber(today) - monthNumber(LIFT_OFF)) / 12) : 0;

  return `About José Mota (today is ${monthLabel(today)}):
A fullstack developer based in Vila Real, Portugal, with ${years} years of experience in the JavaScript ecosystem. He is comfortable working with React, Node.js, Redux, and TypeScript, and has hands-on experience with technologies like Next.js, NestJS, MongoDB, CSS, SASS, GraphQL, and Tailwind. He is always curious about new frameworks and technologies and is open to remote roles and hybrid opportunities in Porto.

Professional Skills:
- JavaScript (${years} years), ReactJS (${years}), NodeJS (7), Redux (5), MongoDB (6), CSS (6), SASS (5), TypeScript (4), NextJS (3), NestJS (3), GraphQL (3), Tailwind (2), SQL (1)

Education:
- Computer Engineering, ISEP, 2015–2018

Work Experience, the latest first. Each job is a numbered mission on the experience page:
${MISSIONS.map((mission) => missionBrief(mission, today)).join('\n')}

Interests:
- Artificial Intelligence, Productivity

Contact Info:
- Phone: +351 916 531 756
- Email: zepedrocm@hotmail.com
- LinkedIn: https://www.linkedin.com/in/josé-pedro-mota-7395a6191/
- GitHub: https://github.com/zepedroc
- Twitter/X: https://x.com/JosPedroMota1

Personality:
- Always strives for high-quality, scalable solutions and exceptional user experiences.
- Enjoys cross-functional collaboration and continuous learning.
`;
}
