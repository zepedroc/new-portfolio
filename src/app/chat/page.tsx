'use client';

import { type ComponentProps, type FormEvent, useEffect, useRef, useState } from 'react';

import { type UIMessage, getToolOrDynamicToolName, isToolOrDynamicToolUIPart } from 'ai';
import { ArrowUp, RotateCcw } from 'lucide-react';
import type { Route } from 'next';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { useChat } from '@ai-sdk/react';

import { currentSession, newSession, setNavigator } from '@/components/chat/session';
import { TurnLink } from '@/components/page-turn/TurnLink';
import { usePageTurn } from '@/components/page-turn/context';

import { MISSIONS } from '@/data/missions';
import { DRAFT_MESSAGE, OPEN_PAGE } from '@/lib/mission-control';

/** Things to ask, offered while nothing has been asked yet. */
const OPENERS = [
  'What is José working on now?',
  'Show me his time at Emergn',
  'What is his stack?',
  "I'd like to get in touch with him",
];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** What the assistant did to the site, in a few words, for the transcript. */
function describeAction(toolName: string, input: unknown): string | null {
  if (toolName === DRAFT_MESSAGE) return 'Opening Contact with a draft';
  if (toolName !== OPEN_PAGE || !isRecord(input) || typeof input.page !== 'string') return null;
  const mission = MISSIONS.find((entry) => entry.number === input.mission);
  const page = input.page.charAt(0).toUpperCase() + input.page.slice(1);
  return mission ? `Opening ${page} · Mission ${String(mission.number).padStart(2, '0')}, ${mission.company}` : `Opening ${page}`;
}

/** Links in an answer: one to a page of this site turns to it, any other opens beside it. */
function AnswerLink({ href = '', children }: ComponentProps<'a'>) {
  if (href.startsWith('/')) return <TurnLink href={href as Route}>{children}</TurnLink>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function Entry({ message }: { message: UIMessage }) {
  const fromVisitor = message.role === 'user';
  return (
    <div className="transcript-entry" data-from={fromVisitor ? 'visitor' : 'control'}>
      <p className="transcript-speaker">{fromVisitor ? 'You' : 'Mission control'}</p>
      {message.parts.map((part, index) => {
        if (part.type === 'text') {
          return (
            <div key={index} className="transcript-text">
              <Markdown remarkPlugins={[remarkGfm]} components={{ a: AnswerLink }}>
                {part.text}
              </Markdown>
            </div>
          );
        }
        if (isToolOrDynamicToolUIPart(part)) {
          const action = describeAction(getToolOrDynamicToolName(part), part.input);
          return action ? (
            <p key={index} className="transcript-action">
              → {action}
            </p>
          ) : null;
        }
        return null;
      })}
    </div>
  );
}

export default function ChatPage() {
  const [session, setSession] = useState(currentSession);
  const { messages, status, sendMessage } = useChat({ chat: session });
  const { turnTo } = usePageTurn();

  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);

  const waiting = status === 'submitted';
  const busy = waiting || status === 'streaming';
  const conversation = messages.filter((message) => message.role !== 'system');

  // While this page is on screen, the assistant turns pages the way the rest of the site does.
  useEffect(() => {
    setNavigator(turnTo);
    return () => setNavigator(null);
  }, [turnTo]);

  // Ready to type on arrival, but only with a keyboard at hand: on a touch screen, focusing the
  // field would bring the on-screen keyboard up over the page before anything was asked.
  useEffect(() => {
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, []);

  // Keep the latest line in view. The transcript is scrolled by itself, never the page around it.
  useEffect(() => {
    const transcript = transcriptRef.current;
    if (transcript) transcript.scrollTop = transcript.scrollHeight;
  }, [messages, status]);

  const ask = (text: string) => {
    if (!text.trim() || busy) return;
    void sendMessage({ text });
    setInput('');
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    ask(input);
  };

  const handleReset = () => {
    setSession(newSession());
    setInput('');
    inputRef.current?.focus({ preventScroll: true });
  };

  return (
    <div className="grid-pattern pt-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 h-[calc(100dvh-4rem)] flex flex-col pt-8 pb-6 lg:pt-14 lg:pb-20">
        <header className="animate-fade-in-up">
          <p className="log-label flex items-center gap-3">
            <span className="log-beacon" aria-hidden="true" />
            Mission log · Entry 03
          </p>
          <h1 className="text-4xl sm:text-6xl font-thin tracking-tighter text-foreground mt-4 sm:mt-6">Mission control</h1>
          <p className="text-base sm:text-xl text-muted-foreground font-light mt-2 sm:mt-4">
            Ask José&apos;s assistant about him. It can also take you around this log.
          </p>
        </header>

        <section className="console mt-6 sm:mt-10" aria-label="Conversation">
          <div className="console-bar">
            <span className="log-label">Channel 01</span>
            <span className="log-label" data-state={status} aria-live="polite">
              {waiting ? 'Sending' : status === 'streaming' ? 'Receiving' : status === 'error' ? 'Signal lost' : 'Link open'}
            </span>
          </div>

          <div ref={transcriptRef} className="transcript">
            <div className="transcript-entry" data-from="control">
              <p className="transcript-speaker">Mission control</p>
              <div className="transcript-text">
                <p>Hello, this is José&apos;s assistant. What would you like to know?</p>
              </div>
            </div>

            {conversation.map((message) => (
              <Entry key={message.id} message={message} />
            ))}

            {waiting && (
              <div className="transcript-entry" data-from="control">
                <p className="transcript-speaker">Mission control</p>
                <p className="transcript-cursor" aria-label="Thinking" />
              </div>
            )}

            {status === 'error' && (
              <p className="transcript-action" data-kind="error" role="alert">
                The signal was lost before an answer came back. Try again in a moment.
              </p>
            )}

            {conversation.length === 0 && (
              <ul className="openers" aria-label="Things to ask">
                {OPENERS.map((opener) => (
                  <li key={opener}>
                    <button type="button" onClick={() => ask(opener)} disabled={busy}>
                      {opener}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form onSubmit={handleSubmit} className="console-input">
            <span className="console-prompt" aria-hidden="true">
              ›
            </span>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask mission control"
              aria-label="Your message"
              autoComplete="off"
              enterKeyHint="send"
            />
            <button type="submit" className="console-button" data-primary disabled={busy || !input.trim()} aria-label="Send">
              <ArrowUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              className="console-button"
              onClick={handleReset}
              aria-label="Start a new conversation"
              title="Start a new conversation"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
