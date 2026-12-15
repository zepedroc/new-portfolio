import { MISSIONS } from '@/data/missions';

/**
 * What mission control (the chat assistant) can do to the site besides talking: the two tools
 * it may call, shared by the server, which offers them to the model, and the browser, which
 * shows the link each one asks for.
 */

/** The pages the assistant can link to, by the name it knows them by. */
export const CONTROL_PAGES = {
  home: '/',
  experience: '/experience',
  side_missions: '/side-missions',
  contact: '/contact',
} as const;

type ControlPage = keyof typeof CONTROL_PAGES;

/** What each of them is called on the link. */
const PAGE_NAMES: Record<ControlPage, string> = {
  home: 'Home',
  experience: 'Experience',
  side_missions: 'Side missions',
  contact: 'Contact',
};

/** The longest question the chat takes, in characters: its field stops there, and the server checks it. */
export const CHAT_QUESTION_MAX_LENGTH = 2000;

export const LINK_TO_PAGE = 'link_to_page';
export const DRAFT_MESSAGE = 'draft_message';

/**
 * What every tool is called with: what the visitor reads above the link. A model left to write
 * that beside the call often leaves it out, so the call carries it.
 */
interface Spoken {
  say: string;
}

/** The line a tool call carries for the visitor, as far as it has arrived. */
export const spokenLine = (input: unknown): string | null =>
  typeof input === 'object' && input !== null && 'say' in input && typeof input.say === 'string' ? input.say : null;

export interface PageLinkInput extends Spoken {
  page: ControlPage;
  /** On the experience page: the number of the mission to bring into view. 0 means none. */
  mission?: number;
}

export interface DraftMessageInput extends Spoken {
  subject: string;
  message: string;
}

/**
 * Something for a page to do once the visitor has been taken to it. Whoever sends the visitor
 * leaves it here; the page takes it when it arrives, once.
 */
interface Arrival {
  mission?: number;
  subject?: string;
  message?: string;
}

/** A link the assistant puts under its reply. Nothing opens until the visitor follows it. */
interface OfferedLink {
  href: (typeof CONTROL_PAGES)[ControlPage];
  label: string;
  /** What the page is to do once the visitor is there. */
  arrival: Arrival;
}

const isControlPage = (page: unknown): page is ControlPage => typeof page === 'string' && Object.keys(CONTROL_PAGES).includes(page);

/** The link a tool call asks for, or null when the call is incomplete or makes no sense. */
export function offeredLink(toolName: string, input: unknown): OfferedLink | null {
  if (typeof input !== 'object' || input === null) return null;

  if (toolName === DRAFT_MESSAGE) {
    const { subject, message } = input as Partial<DraftMessageInput>;
    if (typeof subject !== 'string' || typeof message !== 'string') return null;
    return { href: CONTROL_PAGES.contact, label: 'Open Contact with the draft', arrival: { subject, message } };
  }

  if (toolName !== LINK_TO_PAGE) return null;
  const { page, mission: wanted } = input as Partial<PageLinkInput>;
  if (!isControlPage(page)) return null;
  const mission = page === 'experience' ? MISSIONS.find((entry) => entry.number === wanted) : undefined;
  const name = PAGE_NAMES[page];
  return {
    href: CONTROL_PAGES[page],
    label: mission ? `Open ${name} · Mission ${String(mission.number).padStart(2, '0')}, ${mission.company}` : `Open ${name}`,
    arrival: mission ? { mission: mission.number } : {},
  };
}

let waiting: Arrival | null = null;

export const leaveForArrival = (arrival: Arrival): void => {
  waiting = arrival;
};

/** What is waiting, left where it is. Reading it changes nothing, so a page may do so as it is drawn. */
export const waitingArrival = (): Arrival | null => waiting;

export const takeArrival = (): Arrival | null => {
  const arrival = waiting;
  waiting = null;
  return arrival;
};

/** Run something once no page is turning: at once, or when the turn under way ends. */
export const afterTheTurn = (run: () => void): void => {
  const root = document.documentElement;
  if (root.dataset.turning !== 'true') {
    run();
    return;
  }
  const watcher = new MutationObserver(() => {
    if (root.dataset.turning === 'true') return;
    watcher.disconnect();
    run();
  });
  watcher.observe(root, { attributes: true, attributeFilter: ['data-turning'] });
};
