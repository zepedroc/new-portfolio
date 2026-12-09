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
    role: 'JavaScript Developer',
    location: 'Remote',
    start: '2022-06',
    end: null,
    summary:
      'Led a team of engineers in the development and successful launch of cutting-edge learning platforms. Oversaw complete implementation processes, ensuring scalability, performance, and exceptional user experience.',
    highlights: [
      {
        when: 'Apr 2026 – Present',
        text: 'Fullstack development of GIS 2.0 for Saúde+, a health insurance management platform',
        stack: ['Laravel', 'PHP', 'React.js', 'TypeScript', 'Vite', 'TanStack Query', 'Tailwind CSS', 'Vitest', 'Pest', 'AWS'],
      },
      {
        when: 'Jul 2025 – Apr 2026',
        text: 'Contributed to Pulse development - internal web platform for employee management processes',
        stack: ['Next.js', 'NestJS', 'SQL', 'Cursor', 'SQL Server Management Studio'],
      },
      {
        when: 'Jan 2024 – Jul 2025',
        text: 'Led team development of Praxis by Emergn learning platform for product managers',
        stack: ['Next.js', 'NestJS', 'MongoDB', 'Playwright', 'Cursor', 'Figma', 'GraphQL', 'DatoCMS', 'React.js'],
      },
      {
        when: 'Jan 2023 – Dec 2023',
        text: 'Developed analytics dashboard and chatbot for Emergn Learning Platform',
        stack: ['Next.js', 'NestJS', 'Cypress', 'Git', 'DatoCMS', 'TypeScript', 'SASS', 'MongoDB', 'LlamaIndex', 'Figma'],
      },
      {
        when: 'Jun 2022 – Jan 2023',
        text: 'Enhanced Fiori Elements by developing new frontend components for Fiori Apps',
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
      'Next.js',
      'NestJS',
      'MongoDB',
      'Playwright',
      'GraphQL',
      'DatoCMS',
      'React.js',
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
    end: '2022-06',
    summary: 'Developed the frontend for União Zoófila website using Contentful as headless CMS.',
    highlights: [
      { text: 'Built frontend for União Zoófila website' },
      { text: 'Integrated Contentful CMS for dynamic content management' },
      { text: 'Developed independent components for reuse across multiple websites' },
    ],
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
      'Transformed legacy internal sites into modern ReactJS applications by developing new components using SharePoint Framework for migration to SharePoint.',
    highlights: [
      { text: 'Successfully migrated internal sites to SharePoint Framework' },
      { text: 'Developed modern ReactJS components replacing legacy systems' },
      { text: 'Improved user experience with contemporary web technologies' },
    ],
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
      'Re-structured GeoMap Platform UI to work with Redux as state manager. Created new components using MaterialUI for improved user interface.',
    highlights: [
      { text: 'Refactored entire UI structure to implement Redux state management' },
      { text: 'Created new components using MaterialUI design system' },
      { text: 'Enhanced geospatial data visualization with OpenLayers integration' },
    ],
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
      'Developed a step-by-step tutorial widget for client websites, enhancing existing features and building new screens. Created complete backend logic for the tutorial system.',
    highlights: [
      { text: 'Built complete tutorial widget system for client integration' },
      { text: 'Created intuitive UI/UX for tutorial creation and management' },
    ],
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

/** How long a mission has lasted, counting its first and last months whole: '2y 10m'. */
export const durationLabel = (start: Month, end: Month): string => {
  const months = Math.max(1, monthNumber(end) - monthNumber(start) + 1);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years ? `${years}y` : '', rest ? `${rest}m` : ''].filter(Boolean).join(' ');
};
