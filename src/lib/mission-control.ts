/**
 * What mission control (the chat assistant) can do to the site besides talking: the two tools
 * it may call, shared by the server, which offers them to the model, and the browser, which
 * carries them out.
 */

/** The pages the assistant can open, by the name it knows them by. */
export const CONTROL_PAGES = {
  home: '/',
  experience: '/experience',
  contact: '/contact',
} as const;

type ControlPage = keyof typeof CONTROL_PAGES;

export const OPEN_PAGE = 'open_page';
export const DRAFT_MESSAGE = 'draft_message';

export interface OpenPageInput {
  page: ControlPage;
  /** On the experience page: the number of the mission to bring into view. */
  mission?: number;
}

export interface DraftMessageInput {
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

let waiting: Arrival | null = null;

export const leaveForArrival = (arrival: Arrival): void => {
  waiting = arrival;
};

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
