import { DefaultChatTransport, type UIMessage } from 'ai';

import { Chat } from '@ai-sdk/react';

import { MISSIONS } from '@/data/missions';
import {
  CONTROL_PAGES,
  DRAFT_MESSAGE,
  type DraftMessageInput,
  OPEN_PAGE,
  type OpenPageInput,
  leaveForArrival,
} from '@/lib/mission-control';

/**
 * The conversation with mission control. It lives here, outside any page, so that it is still
 * there when the visitor comes back to the chat, and so that the assistant can send the visitor
 * to another page without losing the thread.
 */

type Navigate = (href: string) => void;

/** How long the assistant's line stays on screen before the page it announced is opened. */
const OPENING_PAUSE_MS = 1100;

let navigate: Navigate | null = null;
let session: Chat<UIMessage> | null = null;

/** The chat page lends its way of turning pages while it is on screen. */
export const setNavigator = (go: Navigate | null): void => {
  navigate = go;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Carry out what the assistant asked for, and say what happened, for it to read. */
function carryOut(toolName: string, input: unknown): string {
  if (!isRecord(input)) return 'Nothing was done: the request could not be read.';

  if (toolName === OPEN_PAGE) {
    const { page, mission } = input as Partial<OpenPageInput>;
    const href = typeof page === 'string' && page in CONTROL_PAGES ? CONTROL_PAGES[page] : undefined;
    if (!href) return 'Nothing was done: there is no such page.';
    const known = typeof mission === 'number' && MISSIONS.some((entry) => entry.number === mission);
    leaveForArrival(page === 'experience' && known ? { mission } : {});
    window.setTimeout(() => navigate?.(href), OPENING_PAUSE_MS);
    return `The ${page} page is now open in front of the visitor.`;
  }

  if (toolName === DRAFT_MESSAGE) {
    const { subject, message } = input as Partial<DraftMessageInput>;
    if (typeof subject !== 'string' || typeof message !== 'string') {
      return 'Nothing was done: a subject and a message are both needed.';
    }
    leaveForArrival({ subject, message });
    window.setTimeout(() => navigate?.(CONTROL_PAGES.contact), OPENING_PAUSE_MS);
    return 'The contact page is now open with the message in the form. It has not been sent: the visitor has to add a name and an email and press send.';
  }

  return 'Nothing was done: unknown request.';
}

function openSession(): Chat<UIMessage> {
  const chat: Chat<UIMessage> = new Chat<UIMessage>({
    transport: new DefaultChatTransport({ api: '/api/chat' }),
    onError: (error) => console.error('Chat error:', error),
    onToolCall: ({ toolCall }) => {
      void chat.addToolOutput({
        tool: toolCall.toolName as never,
        toolCallId: toolCall.toolCallId,
        output: carryOut(toolCall.toolName, toolCall.input) as never,
      });
    },
  });
  return chat;
}

export const currentSession = (): Chat<UIMessage> => (session ??= openSession());

export const newSession = (): Chat<UIMessage> => {
  void session?.stop();
  session = openSession();
  return session;
};
