# Contrato de revisão deste repositório

Lido pela skill `/codex-review`. O texto é entregue ao revisor como contexto do projeto, e as
secções «Revisores» e «Checks» dizem à skill o que correr.

## Contexto

Portfólio pessoal de José Mota, público e sem contas de utilizador.

- **Stack:** Next.js 16 (App Router, Turbopack), React 19 com o React Compiler ligado
  (`reactCompiler` no `next.config.js`), TypeScript 6, Tailwind CSS v4, gerido com bun
  (`bun.lockb` é o único lockfile). Deploy na Vercel. Não há base de dados, autenticação nem
  backend próprio.
- **Páginas:** Home, Experience, Side missions, Chat e Contact, por esta ordem
  (`src/components/page-turn/context.ts`). A passagem entre elas é uma página a virar
  (`src/components/page-turn/`), que fotografa a página atual para um canvas WebGL e se apoia em
  dois contextos internos do router do Next. Uma página nova entra também em `src/app/sitemap.ts` e
  em `src/lib/mission-control.ts`, para o assistente poder dar o link.
- **Side missions:** o trabalho open source e os hobbies, com os dados em `src/data/side-missions.ts`.
  - O número de pull requests integrados no Left to Solve é contado no GitHub, no servidor
    (`src/lib/side-missions.ts`), e guardado durante uma hora. O `GITHUB_TOKEN` é opcional. Quando o
    GitHub não responde, a página lança um erro de propósito, para o Next manter a versão anterior;
    a build, o `next dev` e o chat usam o último número escrito nos dados.
  - Os clips dos hobbies (`src/components/side/Footage.tsx`) só recebem o `src` quando o visitante
    carrega neles. É por desenho: a fotografia da página a virar espera por todos os vídeos que
    tenham endereço, e um que ninguém abriu nunca chegaria a carregar.
- **AI:** AI SDK 7 (`ai`, `@ai-sdk/react`; pede Node.js 22 ou mais recente) através do Vercel AI
  Gateway. O modelo e o de reserva estão em `src/lib/ai.ts`. São pagos com o crédito mensal da
  Vercel e têm um limite de pedidos. Todas as chamadas levam `disallowPromptTraining`: o gateway
  recusa quem treina com o que recebe. Não há uma última reserva gratuita, de propósito: quando
  nenhum dos dois responde, o chat e os rascunhos falham. O raciocínio do modelo conta para o limite
  de tokens e por isso é pedido baixo (`REASONING`); uma resposta vazia do chat é enviada como erro,
  para a página dizer que o sinal se perdeu. O `zod` está nas dependências porque o
  SDK o pede; o código do site não o importa.
  - `/api/chat`: `streamText` com duas ferramentas (`link_to_page`, `draft_message`) que não correm
    no servidor: o browser mostra um link por baixo da resposta e nada abre até o visitante o seguir.
  - `/api/contact/draft` e `/api/contact/draft/improve`: `generateText` para o rascunho da mensagem
    e a sua revisão. O email do visitante nunca é enviado ao modelo.
  - O que o assistente sabe sobre o José é montado por `src/lib/about-jose.ts`. Os empregos vêm de
    `src/data/missions.ts` e o open source e os hobbies de `src/data/side-missions.ts`, para que o
    chat não contradiga as páginas Experience e Side missions.
- **Contacto:** o formulário é enviado para o Formspree a partir do browser.
- As três rotas de API são públicas por desenho.

## Convenções

- Comentários em inglês, em frases simples, são a convenção do repositório. Não são um achado.
- Identificadores e texto do site em inglês.
- Há poucos testes automáticos (Playwright). `tests/pages.spec.ts` abre as cinco páginas e vira de uma
  para a outra. `tests/ai.spec.ts` verifica, com um modelo a fingir, o que as três rotas de AI pedem
  ao gateway, e que o formulário de contacto funciona sem rascunho. A falta de mais testes não é um
  achado; um comportamento errado é.
- A formatação com o Prettier não é verificada e os ficheiros existentes divergem dela. Não reportar
  formatação.
- As dependências têm versões exatas no `package.json`.
- O ESLint corre as regras recomendadas do `eslint-plugin-react-hooks`, que incluem as do React
  Compiler. Um componente que as quebre deixa de ser otimizado pelo compilador: é um achado.
- O compilador memoriza por si. `useMemo`, `useCallback` e `React.memo` novos só se justificam
  quando a identidade do valor importa fora do render (uma dependência de um efeito, por exemplo).
- O que depende do relógio do visitante lê-se com `useClock` (`src/lib/use-clock.ts`), não com
  `setState` dentro de um efeito.
- O `AGENTS.md` na raiz é escrito pelo `next dev`, não pelo autor.

## Revisores

Nenhum revisor obrigatório além do que a skill escolhe pelo tamanho do diff.

Foco correctness: FOCO EXCLUSIVO: correção e bugs — lógica errada, casos limite, estado que sobrevive entre páginas (a conversa do chat e o que uma página deixa para a seguinte), contratos entre o browser e as rotas de API, e o que acontece quando o modelo responde de forma inesperada (campo em falta, texto vazio ou demasiado longo, ferramenta chamada sem texto).
Foco security: FOCO EXCLUSIVO: segurança — rotas públicas que chamam um modelo pago ou limitado (abuso, esgotar a quota), validação e limites do input, dados pessoais do visitante enviados a terceiros, injeção de instruções no prompt, HTML ou links vindos do modelo que chegam ao ecrã, segredos expostos ao browser.
Foco performance: FOCO EXCLUSIVO: performance — peso do JavaScript enviado para cada página, trabalho repetido a cada render ou a cada token recebido, fugas de memória (listeners, observers, texturas WebGL por libertar), e pedidos ao modelo que podiam ser evitados. Reporta apenas o que se nota num portfólio com pouco tráfego.

## Checks

Correr por esta ordem, um de cada vez:

1. `bun run lint` — termina com um aviso conhecido em `src/app/layout.tsx`
   (`react-refresh/only-export-components`); qualquer outro resultado é novo.
2. `bunx tsc --noEmit`
3. `bun run knip` — termina sem achados; qualquer achado é novo.
4. `bun run build` — `next build` e `next start` partilham a pasta `.next`: parar primeiro o
   servidor de produção local e voltar a arrancá-lo depois. O `next dev` usa `.next/dev` e pode
   ficar a correr. A build já não corre o lint, por isso o passo 1 é o único que o faz.
5. `bun run test` — corre sobre a build do passo 4, com um servidor próprio na porta 3100.

O GitHub corre os mesmos checks a cada push (`.github/workflows/checks.yml`). Não há formatadores
para correr.
