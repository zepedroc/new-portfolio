## José Mota — Portfolio

A black-and-white portfolio set as a mission log, built with Next.js App Router and Tailwind CSS. Its pages turn like the pages of a book, the home page has an astronaut and a dog drawn in characters, and the experience page is a timeline of the jobs so far. It features a chat assistant and an AI-enhanced contact form, both served through the Vercel AI Gateway with the AI SDK.

## Architecture

```mermaid
flowchart TB
    subgraph Client["🖥️ Browser"]
        UI[Portfolio UI]
    end

    subgraph NextJS["⚡ Next.js App (Vercel)"]
        subgraph Pages["Pages"]
            Home["/"]
            Exp["/experience"]
            Side["/side-missions"]
            Chat["/chat"]
            Contact["/contact"]
        end
        subgraph API["API Routes"]
            ChatAPI["/api/chat"]
            DraftAPI["/api/contact/draft, /api/contact/draft/improve"]
        end
    end

    subgraph External["☁️ External Services"]
        Gateway["Vercel AI Gateway (LLM)"]
        Formspree["Formspree (Form Submissions)"]
    end

    UI --> Pages
    Chat --> ChatAPI
    Contact --> DraftAPI
    Contact -.->|"POST form"| Formspree
    ChatAPI -->|"AI SDK"| Gateway
    DraftAPI -->|"AI SDK"| Gateway
```

### Tech stack

- **Framework**: Next.js 16 (App Router, TypeScript, React Compiler), React 19
- **Styling**: Tailwind CSS v4
- **UI Components**: shadcn/ui (the button)
- **Icons**: lucide-react, react-icons
- **Graphics**: three.js for the page turn and the crew on the home page, modern-screenshot to photograph the page being turned
- **AI**: Vercel AI SDK (`ai`) through the Vercel AI Gateway, with one model for everything and one in reserve, named in `src/lib/ai.ts`. Every call asks the gateway to refuse providers that train on prompts
  - **Chat**: server route at `/api/chat`
  - **Contact Form AI**: server routes at `/api/contact/draft` and `/api/contact/draft/improve`
- **Form Handling**: Formspree for form submission
- **Content**: react-markdown with remark-gfm for markdown rendering
- **Analytics**: `@vercel/analytics`

### Key features

- **Home**: The name, a clock counting the years of experience, and the crew: an astronaut and a dog made of characters, which turn to the pointer and scatter when pressed
- **Experience**: The jobs as a mission log along a flight path, with a timeline of all of them at the top. The jobs are data, in `src/data/missions.ts`
- **Side missions**: His open source work, any project of his own, and what he does off duty. They are data too, in `src/data/side-missions.ts`. The number of pull requests merged into Left to Solve is counted on GitHub (`src/lib/side-missions.ts`): the page is made again at most once an hour, and keeps its last number when GitHub does not answer. A hobby has a line about it (`detail`), which the assistant is told too, and can have a short clip (`footage`): it lies in greys until it is pressed, and is only fetched then
- **Chat**: Conversational assistant about José (`/chat` → `/api/chat`). It is told about his jobs and side missions from the same data as those pages. It can put a link to a page of the site under a reply, and write a message that opens in the contact form
- **Contact Form**: AI-enhanced contact form. What is in it is kept while the visitor is on another page, until the tab is reloaded (`src/components/contact/session.ts`). It has two features:
  - **Draft with AI**: Generates a draft message from the name and the subject. A message the visitor had already written can be put back, also after the draft is revised.
  - **Revise the draft**: Refines the draft to an instruction about tone, length or details.
- **Page turn**: Every page is a sheet that turns: from a link, a drag on a bottom corner, a sideways swipe on a touch screen, an arrow key, or the browser's back and forward buttons. With reduced motion the pages change without it. The pages and their order are in `src/components/page-turn/context.ts`; a page added there also goes in `src/app/sitemap.ts`, and in `src/lib/mission-control.ts` for the assistant to link to it.
- **Sharing and search**: The picture a shared link shows is `src/app/opengraph-image.png`. It is a still drawn from the home page, to be drawn again when the home page changes. `sitemap.xml` and `robots.txt` are generated (`src/app/sitemap.ts`, `src/app/robots.ts`), and take the site's address from Vercel (`src/lib/site-url.ts`).

## Getting started

### Installation

The lockfile is `bun.lockb`.

```bash
bun install
```

Notes:

- **Chat Assistant and Contact Form AI Features**: Both call the model named in `src/lib/ai.ts` through the Vercel AI Gateway. Locally, an `AI_GATEWAY_API_KEY` is required; on Vercel the project's own token is used. One visitor may make ten model calls a minute (`src/lib/rate-limit.ts`).
- **Contact Form Submission**: Posts to `https://formspree.io/f/<id>` using `NEXT_PUBLIC_FORMSPREE_FORM_ID`, which is read when the site is built.
- **Side Missions Count**: `GITHUB_TOKEN` is optional. With it, the count of merged pull requests is asked as that GitHub account, which has its own allowance. Without it, or once it has expired, the question is asked without a key and is counted against the server's address, which a host shares with other sites. A fine-grained token with access to public repositories only and no permissions is enough.

### Development

```bash
bun run dev
```

Runs the Next.js dev server with Turbopack.

### Build & start

```bash
bun run build
bun run start
```

### Lint & typecheck

```bash
bun run lint
bun run tsc
```

### Tests

```bash
bunx playwright install chromium # once
bun run build
bun run test
```

They open every page of the built site in a browser and turn from each to the next (`tests/pages.spec.ts`), and check that the contact form keeps what is written in it (`tests/contact.spec.ts`). They also check, with a stand-in for the model, what the AI routes ask of the gateway, and that the contact form still works when no draft can be written (`tests/ai.spec.ts`). They start a server of their own on port 3100, and need no key.

GitHub runs the lint, `knip`, the build, the types and the tests on every push (`.github/workflows/checks.yml`).

## Scripts

- **dev**: `next dev --turbo`
- **build**: `next build`
- **start**: `next start`
- **lint**: `eslint .`
- **tsc**: `tsc`
- **knip**: `knip`
- **test**: `playwright test`
