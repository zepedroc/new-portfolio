import { convertToModelMessages, jsonSchema, streamText, tool } from 'ai';

import { groq } from '@ai-sdk/groq';

import { MISSIONS } from '@/data/missions';
import {
  CONTROL_PAGES,
  DRAFT_MESSAGE,
  type DraftMessageInput,
  OPEN_PAGE,
  type OpenPageInput,
} from '@/lib/mission-control';

/**
 * What the assistant can do to the site. Neither tool runs here: the call goes to the visitor's
 * browser, which turns the page.
 */
const tools = {
  [OPEN_PAGE]: tool({
    description:
      'Open a page of this portfolio in front of the visitor. Use it when they ask to see, show, open or go to something that is on a page.',
    inputSchema: jsonSchema<OpenPageInput>({
      type: 'object',
      properties: {
        page: { type: 'string', enum: Object.keys(CONTROL_PAGES) },
        mission: {
          type: 'integer',
          minimum: 1,
          maximum: MISSIONS.length,
          description: 'Only with the experience page: the number of the job to bring into view.',
        },
      },
      required: ['page'],
      additionalProperties: false,
    }),
  }),
  [DRAFT_MESSAGE]: tool({
    description:
      'Open the contact page with a message to José already written in the form, for the visitor to review, complete and send. Use it when they ask you to contact José, or to write or send him a message.',
    inputSchema: jsonSchema<DraftMessageInput>({
      type: 'object',
      properties: {
        subject: { type: 'string', description: 'A short subject line.' },
        message: { type: 'string', description: 'The message, written in the first person as the visitor.' },
      },
      required: ['subject', 'message'],
      additionalProperties: false,
    }),
  }),
};

const SITE_GUIDE = `
This site, and what you can do on it:
- You are the "mission control" of José's portfolio, which is presented as a mission log. Keep the plain, friendly voice above; do not play a character.
- Pages: home, experience (his jobs, each numbered as a mission), chat (this page) and contact (a form that reaches José).
- Missions on the experience page: ${[...MISSIONS]
  .sort((a, b) => a.number - b.number)
  .map((mission) => `${mission.number} = ${mission.company}`)
  .join(', ')}.
- When the visitor asks to see something, call ${OPEN_PAGE} (with the mission number when they name a company or project). First say in one short sentence where you are taking them.
- When the visitor wants to reach José, call ${DRAFT_MESSAGE} with a subject and a message written for them. Tell them they still have to add their name and email and press send: you cannot send it yourself.
- Only call a tool when the visitor asks for it. A question is answered here, in the chat.
`;

export async function POST(req: Request): Promise<Response> {
  const { messages } = await req.json();
  const modelMessages = convertToModelMessages(messages ?? []);

  const SYSTEM_PROMPT = `You are José's assistant. Be concise, friendly, and helpful. Always talk about José in the third person.
    
    About José Mota:
A fullstack developer based in Vila Real, Portugal, with 8 years of experience in the JavaScript ecosystem. You are comfortable working with React, Node.js, Redux, and TypeScript, and have hands-on experience with technologies like Next.js, NestJS, MongoDB, CSS, SASS, GraphQL, and Tailwind. You are always curious about new frameworks and technologies and are open to remote roles and hybrid opportunities in Porto.

Professional Skills:
- JavaScript (8 years), ReactJS (8), NodeJS (7), Redux (5), MongoDB (6), CSS (6), SASS (5), TypeScript (4), NextJS (3), NestJS (3), GraphQL (3), Tailwind (2), SQL (1)

Education:
- Computer Engineering, ISEP, 2015–2018

Work Experience:
- Helppier (Feb 2018–Nov 2020): Developed a step-by-step tutorial widget for client websites. Fullstack development with JavaScript, ReactJS, Redux, NodeJS, MongoDB, MeteorJS, SASS, HTML5, Figma.
- Celfinet (Aug 2019–Nov 2019, Outsourcing): Refactored and extended the GeoMap Platform using Redux, ReactJS, SASS, MaterialUI, and OpenLayers.
- Natixis (Nov 2020–Dec 2021, Outsourcing): Migrated internal legacy sites to a new ReactJS application using SharePoint Framework, TypeScript, SASS, CSS3, HTML5.
- Particle Forward (May 2022–Jun 2022): Developed the frontend for União Zoófila’s website with ReactJS, TypeScript, NextJS, CSS3, HTML5, and Contentful.
- Emergn (Jun 2022–Present):
  - SAP Fiori Elements: Developed and enhanced frontend components with JavaScript, TypeScript, XML, SAPUI5, Git, Jest.
  - Emergn Learning Platform: Built analytics dashboard, chatbot, and integration tests, using NextJs, NestJS, Cypress, Git, DatoCMS, TypeScript, SASS, MongoDB, LlamaIndex, Figma.
  - Praxis by Emergn (Jan 2024–Jul 2025): Led engineering team to launch a scalable learning platform for product managers. Used Next.js, NestJS, MongoDB, Playwright, Cursor, Figma, GraphQL, DatoCMS, React.js.
  - Pulse (Jul 2025–Apr 2026): Worked on streamlining employee management through an internal web platform; involved in Next.js, NestJS, SQL, Cursor, SQL Server Management Studio.
  - GIS 2.0 for the client Saúde+ (Apr 2026–Present): Fullstack development of a health insurance management platform. Uses Laravel, PHP, React.js, TypeScript, Vite, TanStack Query, Tailwind, Vitest, Pest, AWS.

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

  const result = streamText({
    model: groq('openai/gpt-oss-120b'),
    system: SYSTEM_PROMPT + SITE_GUIDE,
    messages: modelMessages,
    tools,
  });

  return result.toUIMessageStreamResponse();
}
