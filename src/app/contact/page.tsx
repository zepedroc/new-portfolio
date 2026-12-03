'use client';

import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';

import { ArrowUpRight, Loader2, Mail, Send, Sparkles, Wand2 } from 'lucide-react';
import { FaGithub, FaLinkedin } from 'react-icons/fa';

import { takeArrival, waitingArrival } from '@/lib/mission-control';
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

const EMPTY_FORM = { name: '', email: '', subject: '', message: '' };

/** Ask one of the draft routes for a message. */
async function requestDraft(path: string, body: Record<string, string>): Promise<string> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Draft request failed with status ${response.status}`);
  const { draft } = (await response.json()) as { draft?: string };
  if (!draft) throw new Error('No draft returned');
  return draft;
}

const baseTime = () =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Lisbon' }).format(new Date());

/** What time it is where José is, so a visitor knows when to expect an answer. */
function BaseClock() {
  const time = useClock(baseTime, 15000);
  return <span className="tabular-nums">{time ?? '--:--'}</span>;
}

/** The message the chat wrote for the visitor it has just sent here, if it did. */
const draftFromChat = () => {
  const arrival = waitingArrival();
  return arrival?.message ? { subject: arrival.subject ?? '', message: arrival.message } : null;
};

export default function ContactPage() {
  // Read as the page is first drawn, so that the form is never seen without it. There is nothing
  // waiting when the page comes from the server: only a link in the chat leaves something.
  const [drafted] = useState(draftFromChat);
  const [form, setForm] = useState(drafted ? { ...EMPTY_FORM, ...drafted } : EMPTY_FORM);
  const [isSending, setIsSending] = useState(false);
  const [isDrafting, setIsDrafting] = useState(false);
  const [isRevising, setIsRevising] = useState(false);
  const [revision, setRevision] = useState('');
  const [hasDraft, setHasDraft] = useState(drafted !== null);
  /** Who the last message was from, once it has gone. */
  const [sent, setSent] = useState<{ name: string; email: string } | null>(null);
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(
    drafted && { kind: 'info', text: 'Drafted by mission control. Add your name and email, change what you like, and send.' },
  );

  const formspreeFormId = process.env.NEXT_PUBLIC_FORMSPREE_FORM_ID;
  const FORMSPREE_ENDPOINT = formspreeFormId ? `https://formspree.io/f/${formspreeFormId}` : undefined;

  // What was waiting is in the form now. Take it away, so that it is not there the next time.
  useEffect(() => {
    takeArrival();
  }, []);

  const handleChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!FORMSPREE_ENDPOINT) {
      setNotice({
        kind: 'error',
        text: 'This form is not connected yet (NEXT_PUBLIC_FORMSPREE_FORM_ID is missing). Please use one of the direct channels.',
      });
      return;
    }

    setIsSending(true);
    setNotice(null);
    try {
      const response = await fetch(FORMSPREE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...form, _replyto: form.email }),
      });
      if (!response.ok) throw new Error('Failed to send message');

      setSent({ name: form.name, email: form.email });
      setForm(EMPTY_FORM);
      setHasDraft(false);
      setRevision('');
    } catch (error) {
      console.error('Error sending message:', error);
      setNotice({ kind: 'error', text: 'Your message could not be sent. Please try again in a moment.' });
    } finally {
      setIsSending(false);
    }
  };

  const canDraft = Boolean(form.name && form.email && form.subject);
  const canRevise = Boolean(hasDraft && form.message && revision);

  const handleDraft = async () => {
    if (!canDraft || isDrafting) return;
    setIsDrafting(true);
    setNotice(null);
    try {
      // The email stays here: the model has no use for it.
      const draft = await requestDraft('/api/contact/draft', { name: form.name, subject: form.subject });
      setForm((current) => ({ ...current, message: draft }));
      setHasDraft(true);
    } catch (error) {
      console.error('Error creating draft:', error);
      setNotice({ kind: 'error', text: 'A draft could not be written just now. Please try again.' });
    } finally {
      setIsDrafting(false);
    }
  };

  const handleRevise = async () => {
    if (!canRevise || isRevising) return;
    setIsRevising(true);
    setNotice(null);
    try {
      const draft = await requestDraft('/api/contact/draft/improve', { draft: form.message, comment: revision });
      setForm((current) => ({ ...current, message: draft }));
      setRevision('');
    } catch (error) {
      console.error('Error improving draft:', error);
      setNotice({ kind: 'error', text: 'The draft could not be revised just now. Please try again.' });
    } finally {
      setIsRevising(false);
    }
  };

  return (
    <div className="min-h-screen pt-16 grid-pattern">
      <div className="max-w-5xl mx-auto px-6 lg:px-8 pt-16 pb-28 lg:pt-24">
        <header className="animate-fade-in-up">
          <p className="log-label flex items-center gap-3">
            <span className="log-beacon" aria-hidden="true" />
            Mission log · Entry 04
          </p>
          <h1 className="text-6xl sm:text-7xl font-thin tracking-tighter text-foreground mt-6">Contact</h1>
          <p className="text-xl text-muted-foreground font-light mt-4">Send a transmission. It reaches José directly.</p>
        </header>

        <div className="grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-x-16 gap-y-14 mt-14 animate-fade-in-up">
          {sent ? (
            <section className="transmission-sent" role="status">
              <p className="log-label flex items-center gap-3">
                <span className="log-beacon" aria-hidden="true" />
                Transmission sent
              </p>
              <p className="text-3xl font-thin tracking-tight text-foreground mt-5">Thank you, {sent.name}.</p>
              <p className="text-lg text-muted-foreground font-light mt-3">
                José will reply to <span className="text-foreground">{sent.email}</span>.
              </p>
              <button type="button" className="log-link mt-8" onClick={() => setSent(null)}>
                Send another
              </button>
            </section>
          ) : (
            <form onSubmit={handleSubmit} className="transmission">
              <div className="grid sm:grid-cols-2 gap-x-8 gap-y-7">
                <label className="log-field">
                  <span>From</span>
                  <input name="name" value={form.name} onChange={handleChange} required placeholder="Your name" autoComplete="name" />
                </label>
                <label className="log-field">
                  <span>Reply to</span>
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    required
                    placeholder="your.email@example.com"
                    autoComplete="email"
                  />
                </label>
              </div>

              <label className="log-field">
                <span>Subject</span>
                <input name="subject" value={form.subject} onChange={handleChange} required placeholder="What is this about?" />
              </label>

              <div className="log-field">
                <div className="flex items-baseline justify-between gap-4">
                  <label htmlFor="message">Message</label>
                  <button
                    type="button"
                    className="log-tool"
                    onClick={handleDraft}
                    disabled={!canDraft || isDrafting}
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
                      onChange={(event) => setRevision(event.target.value)}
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
                      disabled={!canRevise || isRevising}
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

              <button type="submit" className="transmission-send" disabled={isSending}>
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
                    <a href={channel.url} target="_blank" rel="noopener noreferrer">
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
