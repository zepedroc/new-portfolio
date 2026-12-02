## José Mota — Portfolio

Minimal, black-and-white portfolio built with Next.js App Router and Tailwind CSS. It features a chat assistant and an AI-enhanced contact form, both served through the Vercel AI Gateway with the AI SDK. The contact form comes with draft generation and improvement capabilities, and an experience timeline.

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

- **Framework**: Next.js 15 (App Router, TypeScript), React 19
- **Styling**: Tailwind CSS v4
- **UI Components**: shadcn/ui
- **Icons**: lucide-react, react-icons
- **AI**: Vercel AI SDK (`ai`) through the Vercel AI Gateway, with one model for everything, named in `src/lib/ai.ts`
  - **Chat**: server route at `/api/chat`
  - **Contact Form AI**: server routes at `/api/contact/draft` and `/api/contact/draft/improve`
- **Form Handling**: Formspree for form submission
- **Content**: react-markdown with remark-gfm for markdown rendering
- **Analytics**: `@vercel/analytics`

### Key features

- **Home**: Hero with minimalist aesthetic
- **Experience**: Work history with technologies and achievements
- **Chat**: Conversational assistant about José (`/chat` → `/api/chat`)
- **Contact Form**: AI-enhanced contact form with two powerful features:
  - **Create Draft**: Generate a professional draft message based on your name and subject. Simply fill in the basic fields and click the sparkles icon to let AI craft your message.
  - **Improve Draft**: Refine your draft with specific instructions. Add feedback about tone, length, or details, and the AI will enhance your message accordingly.
- **Global navigation** and glass-style UI

## Getting started

### Installation

```bash
npm install
```

Notes:

- **Chat Assistant and Contact Form AI Features**: Both call the model named in `src/lib/ai.ts` through the Vercel AI Gateway. Locally, an `AI_GATEWAY_API_KEY` is required; on Vercel the project's own token is used.
- **Contact Form Submission**: Posts to `https://formspree.io/f/<id>` using `NEXT_PUBLIC_FORMSPREE_FORM_ID`.

### Development

```bash
npm run dev
```

Runs the Next.js dev server with Turbo mode.

### Build & start

```bash
npm run build
npm start
```

### Lint & typecheck

```bash
npm run lint
npm run tsc
```

## Scripts

- **dev**: `next dev --turbo`
- **build**: `next build`
- **start**: `next start`
- **lint**: `eslint .`
- **tsc**: `tsc`
- **knip**: `knip`
