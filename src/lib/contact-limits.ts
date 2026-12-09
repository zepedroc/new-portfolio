/**
 * How long each field of the contact form may be, in characters. The form stops there, and the
 * draft routes check the same, so that whatever the form holds can be sent to them.
 */
export const CONTACT_LIMITS = {
  name: 100,
  subject: 200,
  /** The longest message the form works with. A draft is never handed back longer than this. */
  message: 5000,
  /** What the visitor asks a revision of the draft to change. */
  comment: 500,
} as const;
