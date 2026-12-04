# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Fuegos d'Azur Admin Panel — a catering management system for orders, budgets/quotes (devis), payments, AI assistants (shopping list and weekly organization), financial reports and event calendar. The team communicates in Spanish.

## Commands

```bash
npm run dev      # Dev server on port 3001
npm run build    # Production build (ignores TS/ESLint errors — run tsc yourself)
npm run lint     # ESLint
npx tsc --noEmit # Type check (the build does NOT fail on type errors)
npx vitest       # Run tests (vitest with jsdom, globals enabled)
npx vitest run src/lib/payments  # Run one folder
```

## Environments — read before touching data

- Branches: `main` = production, `staging` = what the client tests (Netlify staging deploy). Work in a branch from `staging`.
- **Staging and production share the same Supabase database and storage.** Anything done in staging (a payment, a regenerated PDF, a migration) is real.
- Migrations live in `database/` and are applied by hand in the Supabase SQL Editor. Log every one in `database/REGISTRO-MIGRACIONES.md`. Until the January 2027 launch: only additive migrations, backup first.

## Tech Stack

- **Framework**: Next.js 16 (App Router) + React 19 + TypeScript 5
- **Database/Auth**: Supabase (PostgreSQL) with SSR cookie-based sessions
- **Styling**: Tailwind CSS 3.4 (CSS variables, HSL) + CSS Modules for some pages
- **UI Components**: shadcn/ui (Radix UI) in `src/components/ui/`
- **State**: TanStack React Query 5
- **Notifications**: Sonner toasts
- **PDFs**: `@react-pdf/renderer`, generated in the browser (`src/lib/pdf/`). The Puppeteer route (`api/generate-budget-pdf`) still exists but no screen calls it.
- **Payments**: Stripe Checkout (`api/payments/stripe/*`)
- **AI**: OpenAI chat completions (`api/ai/*`)
- **Email**: Resend
- **Charts**: Recharts
- **Deployment**: Netlify, Node 20 LTS

## Architecture

### Path alias
`@/*` maps to `./src/*` (configured in tsconfig.json).

### App Router structure (`src/app/`)
- `(admin)/` — Protected admin routes wrapped in a layout with Sidebar + Header: `orders`, `budgets`, `calendar`, `payments` (Cobros), `asistentes-preview` (shopping list assistant), `organizacion-preview` (weekly organization), `templates-preview`, `reports`. `calculator` and `prices` are reachable by URL but not in the menu; `reminders` is unused.
- `api/` — Route Handlers: email, budgets, products, `payments/` (Stripe checkout, webhook, manual record), `ai/` (shopping list, mise en place)
- `payments/success`, `payments/cancel` — public pages Stripe redirects the paying client to
- `login/` — Auth page

### Authentication flow
- `src/proxy.ts` (Next 16 name for middleware) protects routes and redirects to `/login`. Public exceptions: the Stripe webhook and the payment result pages.
- Browser client: `src/lib/supabaseClient.ts`; server client: `src/utils/supabase/server.ts`
- API routes check the session themselves with `supabase.auth.getUser()` — do not rely on the proxy alone.

### Data layer
- **Services** (`src/services/`): `ordersService.ts`, `budgetsService.ts`, `externalBudgetsService.ts`
- **Hooks** (`src/hooks/`): `useOrders`, `useBudgets`, `useApprovedOrders`, etc. — React Query wrappers
- **Types** (`src/types/`): `index.ts` (CateringOrder, …), `src/lib/types/budget.ts` (BudgetData)

### Payments (`src/lib/payments/`, `src/components/Payments/`)
- Payment state lives in the JSONB `catering_orders.payment` (`paymentHistory` is the source of truth; `paidAmount` is a summary). Reports read it too.
- The amount to charge comes from the order's ruling budget: highest-version approved budget (`budgetTotal.ts`), then the stored total, then the estimate. Server and screen use the same function.
- The server always validates the amount against what is pending; the webhook is idempotent by session id.

### Admin settings (`src/lib/settings/adminSettings.ts`)
- Assistant prompts, staff and assignments are stored in the `admin_settings` table (key → JSON), with a localStorage copy. If the table does not exist, it falls back to localStorage.

### Claude connector (`src/app/api/mcp/`, `src/lib/agentApi/`)
- MCP server (mcp-handler, stateless Streamable HTTP) that the client adds to Claude Team as a custom connector. 7 tools: read (buscar_cliente, ver_evento, eventos_de_la_semana, eventos_sin_carpeta), additive writes (agregar_nota, guardar_link_carpeta) and proponer_cambio, which only creates a pending row in `change_proposals` that a person accepts in the order row (`ProposalsBanner`). There is no tool to approve budgets, change prices, send email, charge or delete — keep it that way: Claude reads third-party emails in the same conversation.
- Auth: OAuth with WorkOS AuthKit (`lib/agentApi/auth.ts`): JWT verified against AuthKit JWKS, issuer, audience = `MCP_RESOURCE_URL`, and the user must be in `MCP_ALLOWED_SUBJECTS` (empty = nobody). `/.well-known/oauth-protected-resource` serves the metadata.
- Env vars: `WORKOS_AUTHKIT_DOMAIN`, `MCP_RESOURCE_URL` (exact public URL of /api/mcp), `MCP_ALLOWED_SUBJECTS`, `SUPABASE_SERVICE_ROLE_KEY`; `MCP_DEV_TOKEN` for local testing only (ignored in production).
- Every write is logged in `agent_actions`. Migration: `database/2026-12-05_conector_claude.sql`.

### Key utilities
- `src/lib/pdf/` — devis PDF (react-pdf) and helpers
- `src/lib/emails/` — Email service (Resend), types, and templates
- `src/lib/productNormalization.ts`, `entreeMapping.ts`, `meatMapping.ts` — Product name normalization
- `src/utils/queryHelpers.ts` — Pagination helpers, input sanitization

## Conventions

- Components use `'use client'` when needed (hooks, state, browser APIs)
- API calls from components use `fetch('/api/...')`
- Mutations use React Query's `useMutation` with cache invalidation and `toast` feedback
- Forms use controlled inputs with `useState` (no form library)
- Code comments and UI text in Spanish; client-facing emails and PDFs in French
- Tests: in vitest's jsdom `window.localStorage` is not available — stub it in the test
