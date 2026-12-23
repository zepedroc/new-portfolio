/** A month, as 'YYYY-MM'. */
type Month = string;

export interface Mission {
  /** Its place in the order the missions began, from 1. */
  number: number;
  company: string;
  /** The company the work was contracted through, if any. */
  via?: string;
  role: string;
  location: string;
  start: Month;
  /** The last month of the mission; null while it is still under way. */
  end: Month | null;
  summary: string;
  /**
   * What was done; `when` dates a line that covers only part of the mission, and `stack` is what
   * that part was built with. The log shows the stack of the whole mission; the chat assistant
   * is told this one too.
   */
  highlights: ReadonlyArray<{ when?: string; text: string; stack?: readonly string[] }>;
  stack: readonly string[];
}

/** The missions, the latest first, as a log reads. */
export const MISSIONS: readonly Mission[] = [
  {
    number: 5,
    company: 'Emergn',
    role: 'Senior JavaScript Developer',
    location: 'Remote',
    start: '2022-06',
    end: null,
    summary:
      'Five projects in one company: from frontend components for SAP Fiori, to leading the team that built Praxis, to fullstack work on a health insurance platform.',
    highlights: [
      {
        when: 'Apr 2026 – Present',
        text: "GIS 2.0 for Saúde+: fullstack across a health insurance management platform, Laravel on the server and React on the client. A bit of everything: beneficiaries and their eligibility, policies, treatment guides, providers' invoices, and the tests around them",
        stack: ['Laravel', 'PHP', 'React.js', 'TypeScript', 'Vite', 'TanStack Query', 'Tailwind CSS', 'Vitest', 'Pest', 'AWS', 'Claude'],
      },
      {
        when: 'Jul 2025 – Apr 2026',
        text: "Pulse: Emergn's internal platform for employee management, in Next.js and NestJS",
        stack: ['Next.js', 'NestJS', 'SQL', 'Cursor', 'SQL Server Management Studio'],
      },
      {
        when: 'Jan 2024 – Jul 2025',
        text: "Praxis: led the team that built and launched Emergn's learning platform for product managers",
        stack: ['Next.js', 'NestJS', 'MongoDB', 'Playwright', 'Cursor', 'Figma', 'GraphQL', 'DatoCMS', 'React.js'],
      },
      {
        when: 'Jan 2023 – Dec 2023',
        text: 'Emergn Learning Platform: built its analytics dashboard and a chatbot on LlamaIndex',
        stack: ['Next.js', 'NestJS', 'Cypress', 'Git', 'DatoCMS', 'TypeScript', 'SASS', 'MongoDB', 'LlamaIndex', 'Figma'],
      },
      {
        when: 'Jun 2022 – Jan 2023',
        text: 'SAP Fiori Elements: new frontend components for Fiori apps, in SAPUI5 and TypeScript',
        stack: ['JavaScript', 'TypeScript', 'XML', 'SAPUI5', 'Git', 'Jest'],
      },
    ],
    stack: [
      'Laravel',
      'PHP',
      'Vite',
      'TanStack Query',
      'Tailwind CSS',
      'Vitest',
      'Pest',
      'AWS',
      'Claude',
      'Next.js',
      'NestJS',
      'MongoDB',
      'Playwright',
      'GraphQL',
      'DatoCMS',
      'React.js',
      'JavaScript',
      'TypeScript',
      'SASS',
      'SAPUI5',
      'Jest',
      'Cypress',
      'LlamaIndex',
      'SQL',
      'Cursor',
      'Azure Service Bus',
    ],
  },
  {
    number: 4,
    company: 'Particle Forward',
    role: 'Software Developer',
    location: 'Remote',
    start: '2022-05',
    end: '2022-05',
    summary: 'Built the frontend of the União Zoófila website in Next.js, with its content managed in Contentful.',
    highlights: [{ text: 'Wrote its components to be reused on other websites' }],
    stack: ['JavaScript', 'React.js', 'TypeScript', 'Next.js', 'Contentful', 'CSS3', 'HTML5'],
  },
  {
    number: 3,
    company: 'Natixis',
    via: 'Altran',
    role: 'Frontend Developer',
    location: 'Remote',
    start: '2020-11',
    end: '2021-12',
    summary:
      "Moved Natixis's internal sites off legacy pages and onto SharePoint, rebuilding them as React components on the SharePoint Framework.",
    highlights: [],
    stack: ['JavaScript', 'React.js', 'TypeScript', 'SASS', 'SharePoint', 'CSS3', 'HTML5'],
  },
  {
    number: 2,
    company: 'Celfinet',
    via: 'Helppier',
    role: 'Frontend Developer',
    location: 'Porto, Portugal',
    start: '2019-08',
    end: '2019-11',
    summary:
      "Restructured the UI of Celfinet's GeoMap platform around Redux, and built new Material-UI components over its OpenLayers maps.",
    highlights: [],
    stack: ['JavaScript', 'React.js', 'Redux', 'SASS', 'OpenLayers', 'HTML5', 'Material-UI'],
  },
  {
    number: 1,
    company: 'Helppier',
    role: 'Fullstack Developer',
    location: 'Porto, Portugal',
    start: '2018-02',
    end: '2020-11',
    summary:
      "Worked on Helppier's product: a widget that walks a website's visitors through step-by-step tutorials, and the screens its clients use to create and manage them. React and Redux on the client, Meteor and MongoDB behind it.",
    highlights: [],
    stack: ['JavaScript', 'React.js', 'Redux', 'Node.js', 'MongoDB', 'MeteorJS', 'SASS', 'HTML5', 'Figma'],
  },
];

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Months since year 0: a number to do sums with. */
export const monthNumber = (month: Month): number => {
  const [year = 0, monthOfYear = 1] = month.split('-').map(Number);
  return year * 12 + (monthOfYear - 1);
};

const BASE_MONTH = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit' });

/** The month it is at `date` where José is, as 'YYYY-MM'. The log counts months by his calendar. */
export const monthAt = (date: Date): Month => BASE_MONTH.format(date);

/** 'Jun 2022' */
export const monthLabel = (month: Month): string => {
  const [year = 0, monthOfYear = 1] = month.split('-').map(Number);
  return `${MONTH_NAMES[monthOfYear - 1] ?? ''} ${year}`;
};

/** 'Jun 2022 → Now', or the one month alone when a mission began and ended in it. */
export const periodLabel = (start: Month, end: Month | null, to = '→'): string =>
  end === start ? monthLabel(start) : `${monthLabel(start)} ${to} ${end ? monthLabel(end) : 'Now'}`;

/** How long a mission has lasted, counting its first and last months whole: '2y 10m'. */
export const durationLabel = (start: Month, end: Month): string => {
  const months = Math.max(1, monthNumber(end) - monthNumber(start) + 1);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years ? `${years}y` : '', rest ? `${rest}m` : ''].filter(Boolean).join(' ');
};
