# G4 Fluxo

Plataforma de gestão de projetos fotovoltaicos da G4 Engenharia.

Next.js 16 + React 19 + Tailwind 4, deployada na Vercel, com Supabase como backend.

## Estrutura

Pasta raiz do projeto Next.js (`package.json`, `next.config.mjs`, `jsconfig.json`)
está em `src/src/src/src/src/src/`, espelhando a estrutura de diretórios do
deployment original na Vercel. Dentro dela, `src/app`, `src/components` e
`src/lib` seguem o layout padrão do App Router.

Rotas principais:
- `app/(app)/*` — painel administrativo (pipeline, propostas, calculadoras, gestão, etc.)
- `app/api/*` — rotas de API (cobrança, geração de documento, notificação, webhook de mudança de etapa)
- `app/integrador`, `app/cliente`, `app/portal` — portais externos (integrador e cliente final)
- `app/login` — autenticação

## Variáveis de ambiente necessárias

| Variável | Uso |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Chave pública (client-side) |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave de serviço (rotas de API / admin) |
| `STRIPE_SECRET_KEY` | Cobrança via Stripe Checkout (opcional — sem ela, cobrança fica desativada) |
| `NEXT_PUBLIC_APP_URL` | Base URL usada nos redirects do checkout |

Sem essas variáveis configuradas, `npm run build` falha na etapa de
pré-renderização estática (o cliente Supabase do lado do browser lança
`supabaseUrl is required` em tempo de build). Na Vercel isso já está
configurado; para build local, crie um `.env.local` com valores reais ou
placeholders.

## Status deste repositório

Reconstrução completa do código-fonte a partir do deployment em produção na
Vercel (que não tinha nenhum repositório Git até este esforço). Todos os
arquivos do deployment foram recuperados e commitados: rotas de API, todas as
páginas do painel administrativo, portais de integrador e cliente, propostas,
componentes compartilhados e módulos de `lib/`, além dos arquivos de
configuração da raiz do projeto.

`npm run build` roda com sucesso (26 rotas, incluindo as páginas dinâmicas
`[id]`) a partir deste estado do repositório.

### Correção aplicada nesta leva

- `app/app/gestao/page.js` referenciava um componente `EditorCampos` que nunca
  havia sido definido nem importado no deployment original (bug pré-existente
  na página de "Prazo por etapa" → condições de etapa). Foi implementado um
  editor inline de condições (campos obrigatórios para avançar de etapa, no
  mesmo formato `{id, label, tipo}` consumido pelo `CondicoesModal` em
  `app/app/projeto/[id]/ProjetoClient.js`).

### Pendências conhecidas (fora do escopo desta reconstrução)

- Migração SQL para criar o tipo de usuário `suporte` (com políticas de RLS)
  ainda está apenas rascunhada no doc do projeto `claude/usuario-suporte-g4.md`
  — falta aplicar e criar o login real do usuário de suporte.
- Investigação mais profunda do concorrente "Homologa Mais" (área logada)
  requer credenciais próprias de acesso.
