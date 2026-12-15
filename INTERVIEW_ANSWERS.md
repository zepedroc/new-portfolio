# Interview Answers

## 1. Something I'm Proud Of

### The AI-Enhanced Contact Form with Iterative Draft Improvement

I'm particularly proud of the **contact form's AI features**, specifically the two-phase approach: **Create Draft** and **Improve Draft**.

#### What It Does

The contact form allows visitors to:
1. **Generate a draft**: Fill in name, email, and subject, then click "Draft with AI" to have AI generate a professional message draft
2. **Iteratively refine the draft**: Once a draft exists, users can provide feedback ("make it more casual", "add more detail about X") and the AI improves it accordingly

#### Why I'm Proud of It

**1. User-Centric Design Decision**

Most AI-powered forms either do nothing or completely write the message for you. I designed this as a **collaborative tool**, the AI assists but the user stays in control. The iterative improvement loop lets users shape the message to their voice without starting from scratch.

**2. Clean Separation of Concerns**

The architecture demonstrates good software design:

- **Frontend (React)**: Manages UI state, loading indicators, and user feedback via notices in the form itself
- **API Layer (Next.js route handlers)**: Checks each field and its length, limits how many requests one visitor can make in a minute, and keeps the model's key on the server
- **AI logic (`src/lib/contact-draft.ts`)**: The prompts and the call to the model live in one module, shared by both routes. The model is reached with the AI SDK through the Vercel AI Gateway, so changing it is a one-line change in `src/lib/ai.ts`

```
Contact Page → /api/contact/draft → Vercel AI Gateway (model)
```

**3. Progressive Enhancement**

The form works without AI features, so users can still manually type their message and submit via Formspree. The AI is additive, not required.

**4. State Management Thoughtfulness**

I track `hasDraft` separately from `form.message` to conditionally show the "Revise the draft" UI only when contextually relevant. This avoids cluttering the interface when the user hasn't engaged with AI features yet.

```tsx
const [hasDraft, setHasDraft] = useState(drafted !== null);
// ...
{hasDraft && form.message && (
  <div className="log-field">
    {/* Revise the draft UI */}
  </div>
)}
```

**5. Keyboard Accessibility**

I added Enter key support for the revision input, making the flow feel natural:

```tsx
onKeyDown={(event) => {
  // Enter here revises the draft; it must not send the message.
  if (event.key !== 'Enter') return;
  event.preventDefault();
  void handleRevise();
}}
```

---

## 2. Something I'd Improve

### Lack of Automated Testing

#### What's Not Ideal

The project currently has **no automated tests**.

#### Why It's a Problem

1. **Regression Risk**: Any change to the AI integration, form logic, or API routes could break functionality without immediate feedback

2. **Refactoring Confidence**: I hesitate to refactor code because it's hard to verify if everything still works correctly after changes

3. **CI/CD Weakness**: There is no CI pipeline, and without tests the build on Vercel only catches type errors, not behavioral bugs

#### Specific Areas That Need Testing

| Area | Test Type | What to Test |
|------|-----------|--------------|
| `missions.ts`, `rate-limit.ts`, `contact-draft.ts` | Unit (Vitest) | Durations and dates of the jobs, the limit of requests per minute, validation of the form's fields |
| Contact form | Integration | Draft creation flow, improvement flow, form submission |
| Chat page | Integration | Message sending, response rendering, reset functionality |
| Full user flows | E2E (Playwright) | Complete contact form journey with AI assistance |

#### How I Would Improve It

**1. Add Playwright for E2E Testing**

I already have experience with Playwright from my work at Emergn. I'd add tests like:

```typescript
test('contact form AI draft flow', async ({ page }) => {
  await page.goto('/contact');
  await page.fill('[name="name"]', 'Test User');
  await page.fill('[name="email"]', 'test@example.com');
  await page.fill('[name="subject"]', 'Project Inquiry');
  
  await page.getByRole('button', { name: 'Draft with AI' }).click();
  await expect(page.locator('[name="message"]')).not.toBeEmpty();
});
```

**2. Add Vitest for Unit Tests**

Fast, modern, and works well with TypeScript:

```typescript
describe('durationLabel', () => {
  it('counts the first and the last month whole', () => {
    expect(durationLabel('2018-02', '2020-11')).toBe('2y 10m');
  });
});

describe('tooManyRequests', () => {
  it('answers 429 once a visitor is over the limit for the minute', () => {
    // Send eleven requests from the same address, verify the last one gets a 429 with Retry-After
  });
});
```

**3. Set Up CI Pipeline**

```yaml
# .github/workflows/test.yml
- name: Run unit tests
  run: bun run test

- name: Run E2E tests
  run: bunx playwright test
```
