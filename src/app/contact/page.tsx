'use client';

import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';

import { ArrowUpRight, Loader2, Mail, Send, Sparkles, Wand2 } from 'lucide-react';
import { flushSync } from 'react-dom';
import { FaGithub, FaLinkedin } from 'react-icons/fa';

import {
  type ContactForm,
  contactSent,
  contactSession,
  openContact,
  placeDraft,
  putBack,
  updateContact,
  useContactSession,
} from '@/components/contact/session';

import { CONTACT_LIMITS } from '@/lib/contact-limits';
import { useClock } from '@/lib/use-clock';

const CHANNELS = [
  {
    name: 'LinkedIn',
    detail: 'Connect professionally',
    url: 'https://www.linkedin.com/in/josé-pedro-mota-7395a6191/',
    icon: FaLinkedin,
  },
  { name: 'GitHub', detail: 'View my code', url: 'https://github.com/zepedroc', icon: FaGithub },
  { name: 'Email', detail: 'zepedrocm@hotmail.com', url: 'mailto:zepedrocm@hotmail.com', icon: Mail },
];

/** Something the visitor can act on: the reason a draft route gave for saying no. */
class DraftRefused extends Error {}

/** Ask one of the draft routes for a message. */
async function requestDraft(path: string, body: Record<string, string>): Promise<string> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const { draft, error } = (await response.json().catch(() => ({}))) as { draft?: string; error?: string };
  // A 4xx says what to change, or to wait; a 5xx only that the model failed.
  if (response.status >= 400 && response.status < 500 && error) throw new DraftRefused(error);
  if (!response.ok) throw new Error(`Draft request failed with status ${response.status}`);
  if (!draft) throw new Error('No draft returned');
  return draft;
}

/** What to tell the visitor when a draft could not be had. */
const draftFailure = (error: unknown, fallback: string) => (error instanceof DraftRefused ? error.message : fallback);

const baseTime = () =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' }).format(new Date());

/** What time it is where José is, so a visitor knows when to expect an answer. */
function BaseClock() {
  const time = useClock(baseTime, 15000);
  return <span className="tabular-nums">{time ?? '--:--'}</span>;
}

/** The form with its fields trimmed: one with nothing but spaces in it is an empty one. */
const trimmed = (form: ContactForm): ContactForm => ({
  name: form.name.trim(),
  email: form.email.trim(),
  subject: form.subject.trim(),
  message: form.message.trim(),
});

export default function ContactPage() {
  // Before the page is first drawn, so that the form is never seen without what the chat wrote.
  useState(openContact);
  const { form, revision, busy, hasDraft, replaced, notice, sent } = useContactSession();
  const isSending = busy === 'sending';
  const isDrafting = busy === 'drafting';
  const isRevising = busy === 'revising';

  const formspreeFormId = process.env.NEXT_PUBLIC_FORMSPREE_FORM_ID;
  const FORMSPREE_ENDPOINT = formspreeFormId ? `https://formspree.io/f/${formspreeFormId}` : undefined;

  // The thanks are for once: the next time, the page opens on the form.
  useEffect(() => () => updateContact({ sent: null }), []);

  const handleChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    updateContact({ form: { ...contactSession().form, [name]: value } });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (busy) return;
    const message = trimmed(form);
    if (Object.values(message).some((value) => !value)) {
      // To the browser, a field with only spaces in it is filled in. Emptied, it asks for it.
      const formElement = event.currentTarget;
      flushSync(() => updateContact({ form: message }));
      formElement.reportValidity();
      return;
    }
    if (!FORMSPREE_ENDPOINT) {
      console.error('Contact form: NEXT_PUBLIC_FORMSPREE_FORM_ID was not set when the site was built.');
      updateContact({
        notice: { kind: 'error', text: 'This form cannot send messages right now. Please use one of the direct channels.' },
      });
      return;
    }

    updateContact({ busy: 'sending', notice: null });
    try {
      const response = await fetch(FORMSPREE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...message, _replyto: message.email }),
      });
      if (!response.ok) throw new Error('Failed to send message');
      contactSent(form);
    } catch (error) {
      console.error('Error sending message:', error);
      updateContact({
        busy: null,
        notice: { kind: 'error', text: 'Your message could not be sent. Please try again in a moment.' },
      });
    }
  };

  const canDraft = Boolean(form.name.trim() && form.email.trim() && form.subject.trim());
  const canRevise = Boolean(hasDraft && form.message.trim() && revision.trim());

  const handleDraft = async () => {
    if (!canDraft || busy) return;
    updateContact({ busy: 'drafting', notice: null });
    try {
      // The email stays here: the model has no use for it.
      const draft = await requestDraft('/api/contact/draft', { name: form.name, subject: form.subject });
      placeDraft(draft, form.message);
      updateContact({ busy: null });
    } catch (error) {
      console.error('Error creating draft:', error);
      updateContact({
        busy: null,
        notice: { kind: 'error', text: draftFailure(error, 'A draft could not be written just now. Please try again.') },
      });
    }
  };

  const handleRevise = async () => {
    if (!canRevise || busy) return;
    updateContact({ busy: 'revising', notice: null });
    try {
      const draft = await requestDraft('/api/contact/draft/improve', { draft: form.message, comment: revision });
      placeDraft(draft, form.message);
      updateContact({ busy: null, revision: '' });
    } catch (error) {
      console.error('Error improving draft:', error);
      updateContact({
        busy: null,
        notice: { kind: 'error', text: draftFailure(error, 'The draft could not be revised just now. Please try again.') },
      });
    }
  };

  return (
    <div className="min-h-screen pt-16 grid-pattern">
      <div className="max-w-5xl mx-auto px-6 lg:px-8 pt-16 pb-28 lg:pt-24">
        <header className="motion-safe:animate-fade-in-up">
          <p className="log-label flex items-center gap-3">
            <span className="log-beacon" aria-hidden="true" />
            Mission log · Entry 05
          </p>
          <h1 className="text-6xl sm:text-7xl font-thin tracking-tighter text-foreground mt-6">Contact</h1>
          <p className="text-xl text-muted-foreground font-light mt-4">Send a transmission. It reaches me directly.</p>
        </header>

        <div className="grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-x-16 gap-y-14 mt-14 motion-safe:animate-fade-in-up">
          {sent ? (
            <section className="transmission-sent" role="status">
              <p className="log-label flex items-center gap-3">
                <span className="log-beacon" aria-hidden="true" />
                Transmission sent
              </p>
              <p className="text-3xl font-thin tracking-tight text-foreground mt-5">Thank you, {sent.name}.</p>
              <p className="text-lg text-muted-foreground font-light mt-3">
                I will reply to <span className="text-foreground">{sent.email}</span>.
              </p>
              <button type="button" className="log-link mt-8" onClick={() => updateContact({ sent: null })}>
                Send another
              </button>
            </section>
          ) : (
            // While the message is on its way its fields are locked: a change to them would be lost.
            <form onSubmit={handleSubmit} className="transmission" data-sending={isSending ? 'true' : undefined}>
              <div className="grid sm:grid-cols-2 gap-x-8 gap-y-7">
                <label className="log-field">
                  <span>From</span>
                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    readOnly={isSending}
                    required
                    maxLength={CONTACT_LIMITS.name}
                    placeholder="Your name"
                    autoComplete="name"
                  />
                </label>
                <label className="log-field">
                  <span>Reply to</span>
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    readOnly={isSending}
                    required
                    placeholder="your.email@example.com"
                    autoComplete="email"
                  />
                </label>
              </div>

              <label className="log-field">
                <span>Subject</span>
                <input
                  name="subject"
                  value={form.subject}
                  onChange={handleChange}
                  readOnly={isSending}
                  required
                  maxLength={CONTACT_LIMITS.subject}
                  placeholder="What is this about?"
                />
              </label>

              <div className="log-field">
                <div className="flex items-baseline justify-between gap-4">
                  <label htmlFor="message">Message</label>
                  <button
                    type="button"
                    className="log-tool"
                    onClick={handleDraft}
                    disabled={!canDraft || busy !== null}
                    title={canDraft ? 'Write a first draft from the subject' : 'Fill in name, email and subject first'}
                  >
                    {isDrafting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    Draft with AI
                  </button>
                </div>
                <textarea
                  id="message"
                  name="message"
                  value={form.message}
                  onChange={handleChange}
                  required
                  maxLength={CONTACT_LIMITS.message}
                  // While the model writes, what is typed here would be lost under its answer.
                  readOnly={busy !== null}
                  aria-busy={isDrafting || isRevising}
                  rows={7}
                  placeholder="Tell me about your project, or just say hi."
                />
              </div>

              {hasDraft && form.message && (
                <div className="log-field">
                  <label htmlFor="revision">Revise the draft</label>
                  <div className="flex items-end gap-3">
                    <input
                      id="revision"
                      value={revision}
                      onChange={(event) => updateContact({ revision: event.target.value })}
                      readOnly={isSending || isRevising}
                      maxLength={CONTACT_LIMITS.comment}
                      onKeyDown={(event) => {
                        // Enter here revises the draft; it must not send the message.
                        if (event.key !== 'Enter') return;
                        event.preventDefault();
                        void handleRevise();
                      }}
                      placeholder="Shorter, warmer, more detail…"
                    />
                    <button
                      type="button"
                      className="console-button"
                      onClick={handleRevise}
                      disabled={!canRevise || busy !== null}
                      aria-label="Revise the draft"
                      title="Revise the draft"
                    >
                      {isRevising ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {notice && (
                <p className="transmission-notice" data-kind={notice.kind} role={notice.kind === 'error' ? 'alert' : 'status'}>
                  {notice.text}
                </p>
              )}

              {/* It stays for as long as there is something to put back, however often the draft is revised. */}
              {replaced.length > 0 && (
                <p className="transmission-notice" role="status">
                  The draft took the place of your message.{' '}
                  <button type="button" className="log-link" onClick={putBack} disabled={busy !== null}>
                    Put your message back
                  </button>
                </p>
              )}

              <button type="submit" className="transmission-send" disabled={busy !== null}>
                {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {isSending ? 'Transmitting' : 'Send transmission'}
              </button>
            </form>
          )}

          <aside className="space-y-12">
            <section>
              <h2 className="log-label">Direct channels</h2>
              <ul className="channels">
                {CHANNELS.map((channel) => (
                  <li key={channel.name}>
                    {/* An address opens the mail program, and leaves no empty tab behind. */}
                    <a
                      href={channel.url}
                      {...(channel.url.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                    >
                      <channel.icon className="w-5 h-5 flex-none" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="channel-name">{channel.name}</span>
                        <span className="channel-detail">{channel.detail}</span>
                      </span>
                      <ArrowUpRight className="channel-arrow w-4 h-4 flex-none" aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h2 className="log-label">Local time at base</h2>
              <p className="font-mono text-2xl text-foreground mt-4">
                <BaseClock />
              </p>
              <p className="log-label mt-1">Vila Real, PT</p>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
