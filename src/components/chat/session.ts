import { DefaultChatTransport, type UIMessage } from 'ai';

import { Chat } from '@ai-sdk/react';

import { DRAFT_MESSAGE, offeredLink } from '@/lib/mission-control';

/**
 * The conversation with mission control. It lives here, outside any page, so that it is still
 * there when the visitor follows one of the assistant's links and comes back to the chat.
 */

let session: Chat<UIMessage> | null = null;

/**
 * What the assistant is told about a call of its own. The chat shows the link the call asks
 * for; nothing is opened until the visitor follows it.
 */
function outcome(toolName: string, input: unknown): string {
  if (!offeredLink(toolName, input)) return 'Nothing was shown: the request could not be read.';
  if (toolName === DRAFT_MESSAGE) {
    return 'A link to the contact page is now under your reply. Following it opens the form with the message written in it. It has not been sent: the visitor has to add a name and an email and press send.';
  }
  return 'A link to the page is now under your reply. The page was not opened: the visitor follows the link when they want to.';
}

function openSession(): Chat<UIMessage> {
  const chat: Chat<UIMessage> = new Chat<UIMessage>({
    transport: new DefaultChatTransport({ api: '/api/chat' }),
    onError: (error) => console.error('Chat error:', error),
    onToolCall: ({ toolCall }) => {
      void chat.addToolOutput({
        tool: toolCall.toolName as never,
        toolCallId: toolCall.toolCallId,
        output: outcome(toolCall.toolName, toolCall.input) as never,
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
