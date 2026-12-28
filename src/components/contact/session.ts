import { useSyncExternalStore } from 'react';

import { takeArrival } from '@/lib/mission-control';

/**
 * What is in the contact form. It lives here, outside the page, so that it is still there when
 * the visitor turns to another page and comes back, and so that a message or a draft under way
 * as they leave ends as it would have. It is kept by this tab only, and goes when it is reloaded.
 */

export interface ContactForm {
  name: string;
  email: string;
  subject: string;
  message: string;
}

interface ContactSession {
  form: ContactForm;
  /** What the visitor asks a revision of the draft to change. */
  revision: string;
  /** What is under way. One thing at a time: a draft, a revision and the message must not cross. */
  busy: 'sending' | 'drafting' | 'revising' | null;
  hasDraft: boolean;
  /** The last message the model wrote here: a draft over it replaces nothing of the visitor's. */
  lastDraft: string;
  /** What the visitor wrote and a draft took the place of, the latest last. It can be put back. */
  replaced: Array<Partial<ContactForm>>;
  notice: { kind: 'info' | 'error'; text: string } | null;
  /** Who the last message was from, once it has gone. */
  sent: { name: string; email: string } | null;
}

const EMPTY: ContactSession = {
  form: { name: '', email: '', subject: '', message: '' },
  revision: '',
  busy: null,
  hasDraft: false,
  lastDraft: '',
  replaced: [],
  notice: null,
  sent: null,
};

let session = EMPTY;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const onServer = () => EMPTY;

export const contactSession = (): ContactSession => session;

export const updateContact = (change: Partial<ContactSession>): void => {
  session = { ...session, ...change };
  listeners.forEach((listener) => listener());
};

export const useContactSession = (): ContactSession => useSyncExternalStore(subscribe, contactSession, onServer);

/**
 * The message is gone, and the thanks take the place of the form. When the chat has written the
 * next one meanwhile the form stays, with that one in it: the thanks would hide it, and it would
 * seem to have gone too.
 */
export function contactSent(gone: ContactForm): void {
  if (session.form === gone) {
    updateContact({ ...EMPTY, sent: { name: gone.name.trim(), email: gone.email.trim() } });
    return;
  }
  updateContact({
    busy: null,
    replaced: [],
    notice: { kind: 'info', text: 'Your earlier message was sent. This one, drafted by mission control, is still to be sent.' },
  });
}

/**
 * What the model wrote goes in the form. Words of the visitor's that it takes the place of are
 * kept, to be put back; an earlier draft, left as it came, is not.
 */
function replaceWith(written: Partial<ContactForm> & { message: string }): void {
  const { form, lastDraft, replaced } = session;
  const own = form.message.trim() !== '' && form.message !== lastDraft;
  const kept = { message: form.message, ...('subject' in written && { subject: form.subject }) };
  updateContact({
    form: { ...form, ...written },
    hasDraft: true,
    lastDraft: written.message,
    replaced: own ? [...replaced, kept] : replaced,
  });
}

/**
 * The draft asked for when the message was `over`. The visitor may have left meanwhile, and come
 * back with a message the chat wrote for them: then that one stays.
 */
export function placeDraft(message: string, over: string): void {
  if (session.form.message === over) replaceWith({ message });
}

/** Puts back what the last draft took the place of. */
export function putBack(): void {
  const { form, replaced } = session;
  updateContact({ form: { ...form, ...replaced.at(-1) }, replaced: replaced.slice(0, -1), notice: null });
}

/** The form as the page opens: with the message the chat wrote, if it has just sent the visitor here. */
export function openContact(): void {
  const arrival = takeArrival();
  if (!arrival?.message) return;
  replaceWith({ subject: arrival.subject ?? '', message: arrival.message });
  updateContact({
    // The last message may have gone while the visitor was away: this is the next one.
    sent: null,
    notice: { kind: 'info', text: 'Drafted by mission control. Add your name and email, change what you like, and send.' },
  });
}
