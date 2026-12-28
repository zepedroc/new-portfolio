'use client';

import { type ComponentProps, type FormEvent, Fragment, useEffect, useRef, useState } from 'react';

import { type UIMessage, getToolName, isToolUIPart } from 'ai';
import { ArrowUp, RotateCcw } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { useChat } from '@ai-sdk/react';

import { currentSession, newSession } from '@/components/chat/session';
import { TurnLink } from '@/components/page-turn/TurnLink';
import { PAGES } from '@/components/page-turn/context';

import { CHAT_QUESTION_MAX_LENGTH, leaveForArrival, offeredLink, spokenLine } from '@/lib/mission-control';

/** This close to the end of the transcript, in pixels, the reader is following it as it grows. */
const FOLLOW_SLACK = 48;

/** The conversation without its last, failed turn: the question that got no answer, and any part of one. */
const withoutFailedTurn = (messages: UIMessage[]) => {
  const question = messages.findLastIndex((message) => message.role === 'user');
  return question >= 0 ? messages.slice(0, question) : messages;
};

/** Things to ask, offered while nothing has been asked yet. */
const OPENERS = [
  'What is José working on now?',
  'Show me his time at Emergn',
  'What is his stack?',
  "I'd like to get in touch with him",
];

/**
 * Links in an answer: one to a page of this site turns to it, one to somewhere else on the site
 * goes there as a plain link (the page still turns, as it does for the browser's back button),
 * an address or a phone number opens the program for it and leaves no empty tab behind, and any
 * other opens beside it.
 */
function AnswerLink({ href = '', children }: ComponentProps<'a'>) {
  if (PAGES.some((page) => page.href === href)) return <TurnLink href={href as Route}>{children}</TurnLink>;
  if (href.startsWith('/') && !href.startsWith('//')) return <Link href={href as Route}>{children}</Link>;
  if (/^(mailto|tel):/i.test(href)) return <a href={href}>{children}</a>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/** The link of a tool call, once the whole call has arrived. One the server refused has none. */
const linkOf = (part: UIMessage['parts'][number]) =>
  isToolUIPart(part) && part.state !== 'input-streaming' && part.state !== 'output-error'
    ? offeredLink(getToolName(part), part.input)
    : null;

/** One entry of the transcript. `live` while its words are still arriving. */
function Entry({ message, live }: { message: UIMessage; live: boolean }) {
  const fromVisitor = message.role === 'user';
  const spoke = message.parts.some((part) => part.type === 'text' && part.text.trim());
  // An answer that came to nothing leaves no entry: the chat says below that the signal was lost.
  if (!live && !spoke && !message.parts.some(linkOf)) return null;
  return (
    <div className="transcript-entry" data-from={fromVisitor ? 'visitor' : 'control'}>
      <p className="transcript-speaker">{fromVisitor ? 'You' : 'Mission control'}</p>
      {message.parts.map((part, index) => {
        if (part.type === 'text') {
          return (
            <div key={index} className="transcript-text">
              {/* The assistant writes Markdown. The visitor's words are shown as they were typed. */}
              {fromVisitor ? (
                <p className="whitespace-pre-wrap">{part.text}</p>
              ) : (
                <Markdown remarkPlugins={[remarkGfm]} components={{ a: AnswerLink }}>
                  {part.text}
                </Markdown>
              )}
            </div>
          );
        }
        if (isToolUIPart(part)) {
          const link = linkOf(part);
          // The line the call carries is the reply, unless the assistant wrote one itself. It is
          // shown as it arrives, but it speaks of a link, and does not stay without one.
          const coming = live && part.state === 'input-streaming';
          const line = !spoke && (link || coming) ? spokenLine(part.input) : null;
          return (
            <Fragment key={index}>
              {line && (
                <div className="transcript-text">
                  <p>{line}</p>
                </div>
              )}
              {link && (
                <p className="transcript-action">
                  <TurnLink href={link.href} onTurn={() => leaveForArrival(link.arrival)}>
                    → {link.label}
                  </TurnLink>
                </p>
              )}
            </Fragment>
          );
        }
        return null;
      })}
    </div>
  );
}

export default function ChatPage() {
  const [session, setSession] = useState(currentSession);
  const { messages, status, sendMessage, setMessages } = useChat({ chat: session });

  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  /** Is the reader at the end of the transcript? Scrolled up to read, they are left there. */
  const followingRef = useRef(true);

  const waiting = status === 'submitted';
  const busy = waiting || status === 'streaming';
  const conversation = messages.filter((message) => message.role !== 'system');

  // Ready to type on arrival, but only with a keyboard at hand: on a touch screen, focusing the
  // field would bring the on-screen keyboard up over the page before anything was asked.
  useEffect(() => {
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, []);

  // Keep the latest line in view, unless the reader has scrolled up to read. The transcript is
  // scrolled by itself, never the page around it.
  useEffect(() => {
    const transcript = transcriptRef.current;
    if (transcript && followingRef.current) transcript.scrollTop = transcript.scrollHeight;
  }, [messages, status]);

  const handleTranscriptScroll = () => {
    const transcript = transcriptRef.current;
    if (!transcript) return;
    followingRef.current = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight <= FOLLOW_SLACK;
  };

  const ask = (text: string) => {
    if (!text.trim() || busy) return;
    // Asked again after the signal was lost: the question that got no answer goes, so that the
    // model is not sent it twice.
    if (status === 'error') setMessages(withoutFailedTurn);
    followingRef.current = true;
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
      {/* With a mouse, the bottom corners of the sheet are there to drag: the console stays clear of them. */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 h-[calc(100dvh-4rem)] flex flex-col pt-8 pb-6 [@media(hover:hover)_and_(pointer:fine)]:pb-20 lg:pt-14 lg:pb-20">
        <header className="motion-safe:animate-fade-in-up">
          <p className="log-label flex items-center gap-3">
            <span className="log-beacon" aria-hidden="true" />
            Mission log · Entry 04
          </p>
          <h1 className="text-4xl sm:text-6xl font-thin tracking-tighter text-foreground mt-4 sm:mt-6">Mission control</h1>
          <p className="text-base sm:text-xl text-muted-foreground font-light mt-2 sm:mt-4">
            Ask José&apos;s assistant about him. It can also take you around this log.
          </p>
        </header>

        <section className="console mt-6 sm:mt-10" aria-label="Conversation">
          <div className="console-bar">
            <span className="log-label">Channel 01</span>
            {/* Not shown: what the channel is doing, said to a screen reader as it changes. */}
            <span className="sr-only" data-state={status} aria-live="polite">
              {waiting ? 'Sending' : status === 'streaming' ? 'Receiving' : status === 'error' ? 'Signal lost' : ''}
            </span>
          </div>

          <div ref={transcriptRef} className="transcript" onScroll={handleTranscriptScroll}>
            <div className="transcript-entry" data-from="control">
              <p className="transcript-speaker">Mission control</p>
              <div className="transcript-text">
                <p>Hello, this is José&apos;s assistant. What would you like to know?</p>
              </div>
            </div>

            {conversation.map((message, index) => (
              <Entry
                key={message.id}
                message={message}
                live={status === 'streaming' && index === conversation.length - 1}
              />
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
              maxLength={CHAT_QUESTION_MAX_LENGTH}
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
