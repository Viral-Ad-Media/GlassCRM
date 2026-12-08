# GlassCRM

A focused, self-hosted sales CRM for **one administrator workspace**, built with React 19, TypeScript, a pure Node.js HTTP server, **Neon PostgreSQL**, and self-managed **Better Auth**. Leads, deals, settings, activity logs, users, sessions, and login rate limits are stored in PostgreSQL — no runtime SQLite database or persistent Render disk is required.

> **Status: Private preview (single workspace).** Public registration, multi-tenant data isolation, team roles, invitations, email delivery, subscription billing, and plan limits are not yet implemented. The public website discloses these limits truthfully and publishes no unapproved prices.

## Documentation

| Document                             | Contents                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| [PRD](docs/PRD.md)                   | Product scope, functional/non-functional requirements, codebase audit, roadmap |
| [CRD](docs/CRD.md)                   | Customer personas, business problems, JTBD, acceptance criteria, SaaS gaps     |
| [TRD](docs/TRD.md)                   | System architecture, database/API contracts, threat model, technical specs     |
| [UI/UX Audit](docs/UI_UX_AUDIT.md)   | Hallmark v2.0.0 review findings, verification results, and waivers             |
| [Design System](design.md)           | Warm-paper Coral palette tokens, typography, controls, and motion rules        |
| [Font License](public/fonts/OFL.txt) | SIL Open Font License for self-hosted Manrope                                  |

## Overview

### Public website

Prerendered static HTML routes served at `/`, `/product`, `/pricing`, and `/contact`:

- Built from shared React templates in `marketing/` by `scripts/prerender.tsx`, which also generates `robots.txt` and `sitemap.xml`.
- Works without JavaScript (navigation links, mobile `<details>` menu, native FAQ disclosures, product captures, and `mailto:` contact links).
- Makes zero `/api/*` requests and excludes the CRM bundle. Only `scripts/legacy-route.ts` loads to redirect legacy root hash bookmarks (`/#/`, `/#/pipeline`, `/#/leads`, `/#/settings`, `/#/billing`) to `/app` with the hash preserved.
- The `/contact` CTA opens a prefilled email draft (`mailto:viraladmediacontent@gmail.com`); it does not submit a backend form or provision an account.

### Authenticated workspace (`/app`)

| Route              | View         | Available behavior                                                                                                                              |
| ------------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `/app#/`           | Dashboard    | KPI totals and Recharts visuals from saved records (`7`, `30`, or `365` days), UTC daily won value, stage volume, and accessible text data      |
| `/app#/leads`      | Leads        | Create, edit, delete (FK-protected), search, status filter, 20-per-page pagination, and formula-safe filtered CSV export (`glasscrm-leads.csv`) |
| `/app#/pipeline`   | Pipeline     | Create, edit, delete, drag-and-drop or keyboard/touch `<select>` movement across `New`, `Qualified`, `Proposal`, `Negotiation`, `Won`, `Lost`   |
| `/app#/settings`   | Settings     | Saved workspace name, support email metadata, and `Light` / `Dark` / `System` appearance                                                        |
| `/app#/billing`    | Capabilities | Truthful summary of installed single-workspace capabilities with no checkout or paid-plan claims                                                |
| `/app#/superadmin` | Superadmin   | Protected platform overview: account/session/record totals, DB/auth health, 25/page user directory, session revocation, and recent activity     |
| Shell              | Navigation   | Global search (leads & deals), `New lead` shortcut, recent activity popover (last 50 events), accessible mobile drawer, and sign-out            |

**Data integrity and reporting notes:**

- Foreign keys (`ON DELETE RESTRICT`) prevent deleting a lead that still has linked deals.
- Lead, deal, and settings mutations write audit entries to `crm_events` inside the same PostgreSQL transaction.
- CSV exports prepend UTF-8 BOM, escape double quotes, and neutralize formula-leading characters (`=`, `+`, `-`, `@`, `\t`, `\r`).
- Revenue and win rate use closed deals' most recent `updatedAt` timestamps grouped in UTC; they are not immutable accounting records. Lead, open-deal, and stage counts reflect the current workspace.
- Moving a deal to `Won` sets probability to `100%`; moving to `Lost` sets `0%`.

## UI and UX

The interface shares warm-paper `oklch()` semantic tokens (`styles/tokens.css`), self-hosted OFL Manrope variable typography, visible keyboard focus outlines, `prefers-reduced-motion` support, `44px`/`48px` minimum tap targets, and quieter secondary/destructive actions. Product captures in `public/product/` are real screenshots using isolated example records, with mobile detail crops.

## Local setup

**Requirements:** Node.js **24** (pinned in `.node-version`, CI, and `render.yaml`; `package.json` allows `>=22.13.0`), npm, and a PostgreSQL connection string. Neon pooled connections are supported — use a separate Neon development branch for local work.

```bash
npm ci
cp .env.example .env.local
```

Configure server-only values in `.env.local`, then start the API and Vite frontend in separate terminals:

```bash
npm run dev:server
```

```bash
npm run dev
```

- Public site: **http://localhost:3000**
- Protected workspace: **http://localhost:3000/app**

Vite proxies `/api` to the backend on port `3001`. Use the configured `CRM_ORIGIN` hostname consistently — non-`GET` `/api/*` requests from any other origin return `403`. Startup runs additive schema migrations before opening the port, then bootstraps the first administrator only when `crm_administrator` is empty.

> **Security note:** `.env` and `.env.*` (except `.env.example`) are ignored by Git. Never prefix `DATABASE_URL`, `BETTER_AUTH_SECRET`, or administrator credentials with `VITE_`. No Gemini API key is required.

### Environment variables

#### Server & runtime

| Variable              | Required            | Default / Fallback                                    | Purpose                                                                                  |
| --------------------- | ------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `DATABASE_URL`        | Yes                 | —                                                     | PostgreSQL URL (use `sslmode=verify-full` with Neon; TLS required in production)         |
| `BETTER_AUTH_SECRET`  | Yes                 | —                                                     | Stable random secret, ≥ 32 chars (`openssl rand -base64 48`)                             |
| `CRM_ADMIN_EMAIL`     | First start only    | —                                                     | Initial administrator email when bootstrapping an empty workspace                        |
| `CRM_ADMIN_PASSWORD`  | First start / reset | —                                                     | Administrator password (`12–1024` characters)                                            |
| `CRM_ORIGIN`          | Prod (if no Render) | `http://localhost:3000` (dev) / `RENDER_EXTERNAL_URL` | Exact browser origin without trailing slash (`https://` required in production)          |
| `RENDER_EXTERNAL_URL` | Optional            | —                                                     | Injected by Render; fallback for `CRM_ORIGIN` and `PUBLIC_SITE_URL`                      |
| `CRM_HOST`            | Optional            | `127.0.0.1`                                           | HTTP bind address (set `0.0.0.0` in production/containers)                               |
| `PORT`                | Optional            | `3001`                                                | HTTP port (assigned automatically by Render)                                             |
| `NODE_ENV`            | Production          | unset                                                 | Set `production` to enable static serving, HSTS, `Secure` cookies, and strict TLS checks |

#### Build, operator CLIs & testing (optional)

| Variable                              | Used by                           | Purpose                                                                           |
| ------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------- |
| `PUBLIC_SITE_URL`                     | `npm run build` (`prerender.tsx`) | Exact canonical origin for static HTML, `sitemap.xml`, and `robots.txt`           |
| `CRM_SUPERADMIN_EMAIL`                | `admin:provision-superadmin`      | Email for explicit superadmin creation/update (avoid leading/trailing whitespace) |
| `CRM_SUPERADMIN_NAME`                 | `admin:provision-superadmin`      | Display name (`1–200` chars)                                                      |
| `CRM_SUPERADMIN_PASSWORD`             | `admin:provision-superadmin`      | Password (`12–1024` chars)                                                        |
| `CRM_SQLITE_PATH`                     | `db:import-sqlite`                | Absolute path to a legacy SQLite CRM file (opened read-only)                      |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` | `npm run test:e2e`                | Path to an existing Chromium binary when downloads are unavailable                |

## Authentication and access control

GlassCRM runs **self-managed Better Auth** on the Node server backed by Neon PostgreSQL (not a separate Neon Managed Auth service), mounted under `/api/auth/` (`/sign-in/email`, `/get-session`, `/sign-out`).

- **Public signup disabled:** `/api/auth/sign-up/email` returns `400`. Creating a Better Auth `"user"` row alone does not grant CRM access — every API request checks membership in `crm_administrator` (`id = 1`) or `crm_superadmins`. Email matching alone never promotes an existing account.
- **Role escalation rules:** A fresh deployment grants its first bootstrap administrator both `crm_administrator` and `crm_superadmins`. Existing or SQLite-imported accounts require explicit operator provisioning; schema migrations never grant the superadmin role.
- **Superadmin dashboard (`/app#/superadmin`):** Protected by a database-backed `role === "superadmin"` check on every request. Allows revoking sessions for any account while preserving the acting session and recording an audit event. Password hashes, session tokens, and secrets are never returned.
- **Sessions & sign-in UX:** Sessions are hard-capped at **8 hours** on the server (`updateAge: 1h`). The sign-in form includes `Show`/`Hide` password and an unchecked-by-default `Remember me` toggle (persistent cookie `Max-Age=28800` when checked; browser-session cookie when unchecked). Passwords are never saved in browser storage.
- **Cookies & revocation:** Cookies are `HttpOnly` and `SameSite=Strict`, plus `Secure` in production. Session cookie caching is disabled so sign-out, password rotation, and superadmin revocation invalidate access immediately.
- **Rate limiting:** Better Auth enforces database-backed rate limits (`60 req / 60s` general auth, `10 req / 900s` on `/sign-in/email`). The server overwrites `x-glasscrm-client-ip` from `req.socket.remoteAddress` so browser headers cannot spoof IPs. Behind Render's proxy, requests may share a conservative login-rate bucket.

## Operator runbooks

### Provision or update a superadmin

Supply `DATABASE_URL`, `BETTER_AUTH_SECRET`, `CRM_SUPERADMIN_EMAIL`, `CRM_SUPERADMIN_NAME`, and `CRM_SUPERADMIN_PASSWORD` in your environment (never commit credentials or run this on normal server startup):

```bash
npm run admin:provision-superadmin
```

For local `.env.local`:

```bash
node --env-file=.env.local --import tsx server/provision-superadmin.ts
```

Creates the account if missing (or preserves its existing user ID and `crm_administrator` membership), sets display name, hashes the password via Better Auth, grants `crm_superadmins`, revokes that account's previous sessions, and records an audit event without printing secrets. Re-running intentionally rotates that account's password.

### Rotate the bootstrap administrator password

Changing `CRM_ADMIN_PASSWORD` alone does not alter an existing account. Set `CRM_ADMIN_PASSWORD` to the new value (`12–1024` chars) and run:

```bash
npm run admin:reset-password
```

For local `.env.local`:

```bash
node --env-file=.env.local --import tsx server/reset-password.ts
```

Updates the `crm_administrator` (`id = 1`) credential account, revokes all of its sessions, and records an audit event in one transaction. _(For standalone superadmins not stored in `crm_administrator`, use `npm run admin:provision-superadmin` instead.)_ The app does not send password-reset emails.

### Apply database migrations explicitly

Startup applies migrations automatically before binding HTTP. To apply them manually against a target branch:

```bash
npm run db:migrate
```

### One-time legacy SQLite import

Imports an older SQLite GlassCRM workspace (read-only source) in a single PostgreSQL transaction, preserving administrator email/password (`legacy:`-prefixed scrypt hash), lead/deal IDs, timestamps, settings, and events. Identical reruns are idempotent via a SHA-256 fingerprint in `crm_imports`; overwriting a populated target is blocked. Existing sessions are not imported, and imported administrators are **not** automatically granted `crm_superadmins`.

1. Stop writes to the old installation and take a consistent SQLite backup (including WAL files).
2. Configure the **empty target** Neon branch's `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `CRM_ORIGIN`.
3. Run the import **before starting the new server**:

```bash
CRM_SQLITE_PATH=/absolute/path/to/crm.sqlite npm run db:import-sqlite
```

4. Start the service and verify sign-in with the existing administrator password. (Run `admin:provision-superadmin` separately if superadmin dashboard access is needed.)
5. Keep the old installation stopped during cutover.

## Deploy on Render with Neon

Deploy one **Node web service** serving both the prerendered site/SPA and API from one HTTPS origin. See `render.yaml` for the optional Blueprint template.

- **Runtime:** Node 24
- **Region:** Virginia (near Neon in AWS `us-east-1`)
- **Build command:** `npm ci --include=dev && npm run build`
- **Start command:** `npm start`
- **Health check:** `GET /api/health` (confirms startup completed without polling or waking Neon)
- **Persistent disk:** Not required

Set `NODE_ENV=production`, `CRM_HOST=0.0.0.0`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `CRM_ADMIN_EMAIL`, and `CRM_ADMIN_PASSWORD` in Render's Environment settings. Keep `BETTER_AUTH_SECRET` stable across deploys. When using a custom domain, set `CRM_ORIGIN=https://your-domain.example` (and `PUBLIC_SITE_URL` if canonical links should match at build time).

Startup applies Better Auth's PostgreSQL schema plus `migrations/001-crm.sql` and `migrations/002-superadmins.sql` under a Neon-pooler-safe transaction advisory lock before accepting requests. Production responses include strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `HSTS`, and `X-Robots-Tag: noindex, nofollow` on `/app`. `SIGTERM`/`SIGINT` drain active requests and close the PostgreSQL pool.

Static-only hosting of `dist/` cannot serve the authenticated API.

## Commands and testing

| Command                              | Purpose                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| `npm run dev`                        | Start Vite dev server on `127.0.0.1:3000` (proxies `/api` → `:3001`)           |
| `npm run dev:server`                 | Start backend with `.env.local` on port `3001`                                 |
| `npm start`                          | Start backend using process environment variables                              |
| `npm run build`                      | Run `typecheck`, Vite dual-entry production build, and `scripts/prerender.tsx` |
| `npm run preview`                    | Preview built Vite output locally (static assets only; no API)                 |
| `npm run db:migrate`                 | Apply Better Auth and SQL migrations (`001`, `002`) idempotently               |
| `npm run db:import-sqlite`           | Import a legacy read-only SQLite workspace into an empty database              |
| `npm run admin:provision-superadmin` | Explicitly create/update a superadmin account and revoke its prior sessions    |
| `npm run admin:reset-password`       | Rotate `crm_administrator` password and revoke all of its sessions             |
| `npm run typecheck`                  | Strict TypeScript check (`tsc --noEmit`)                                       |
| `npm run lint`                       | ESLint 10 + React Hooks checks                                                 |
| `npm run format`                     | Format repository files with Prettier                                          |
| `npm run format:check`               | Verify Prettier formatting                                                     |
| `npm test`                           | Build, then run `node:test` suites (`tests/*.test.ts`)                         |
| `npm run test:e2e`                   | Run Playwright Chromium E2E suites (`tests/browser/*.spec.ts`)                 |
| `npm run check`                      | Run `lint` followed by `test`                                                  |

### Test environment

Integration and browser tests launch isolated, temporary **real PostgreSQL instances** via `embedded-postgres` with ephemeral OpenSSL TLS certificates (`sslmode=verify-full`). They never touch a production Neon database. OpenSSL and an unprivileged OS user are required.

To run browser tests locally (ports `3000` and `3001` must be free):

```bash
npx playwright install chromium
npm run test:e2e
```

**Automated coverage:** disabled signup, server-side role/superadmin enforcement, credential/token redaction, `Remember me` vs. session cookies (≤ 8h), password visibility toggle, login throttling (`429`), CSRF origin protection, logout/reset/superadmin session revocation, lead/deal CRUD, FK deletion guards, transactional rollback, legacy SQLite import & idempotency, production static serving & security headers, zero-JS marketing navigation/FAQ/isolation, legacy bookmark redirects, and desktop/mobile workflows.

**CI (`.github/workflows/ci.yml`):** Runs `format:check`, `check` (lint, typecheck, build, prerender, integration tests), `npm audit --audit-level=moderate`, and Playwright Chromium E2E on Node 24. A root `overrides.minimatch` (`^11.0.1`) in `package.json` pins a patched `minimatch` release for the ESLint toolchain.

## Repository structure

```text
index.html                     Public marketing HTML template (zero CRM JS)
app.html                       Protected workspace SPA HTML entry (noindex)
index.tsx                      React 19 root mount
App.tsx                        HashRouter, lazy workspace routes, and shell
workspace.tsx                  Authenticated workspace context, api() client, sign-in UI
auth-client.ts                 Better Auth React client
shared.ts                      Strict Zod schemas, types, stages, currency/metrics helpers
index.css                      Tailwind CSS v4 theme bindings and workspace styles
components/                    Editor dialog, Header, and Sidebar
pages/                         Dashboard, Pipeline, Leads, Settings, Billing, Superadmin
marketing/                     Static marketing templates (Home, Product, Pricing, Contact) + CSS
styles/                        tokens.css, base.css, and fonts.css
scripts/
  prerender.tsx                Build-time HTML prerenderer, sitemap.xml, and robots.txt
  legacy-route.ts              Legacy root hash-bookmark redirect to /app
server/
  index.ts                     Pure node:http API, static asset server, headers, shutdown
  runtime.ts                   Origin validation and pool/auth initialization
  database.ts                  PostgreSQL pool, production TLS guard, transaction helper
  auth.ts                      Better Auth config, legacy scrypt verifier, rate limits
  migrate.ts / migrate-cli.ts  Advisory-locked schema migration runner and CLI
  bootstrap.ts                 First-start administrator + superadmin initialization
  store.ts                     Transactional CRM persistence and role checks
  superadmin.ts                Superadmin provisioning, overview CTE, session revocation
  provision-superadmin.ts      Operator superadmin provisioning CLI
  reset-password.ts            Administrator password recovery CLI
  import-sqlite.ts             One-time read-only legacy SQLite importer
migrations/
  001-crm.sql                  CRM tables, indexes, singleton checks, and foreign keys
  002-superadmins.sql          Explicit superadmin role grants table
public/                        Favicon, self-hosted Manrope WOFF2 + OFL.txt, product captures
tests/                         node:test suites, embedded-postgres TLS harness, Playwright specs
docs/                          PRD.md, CRD.md, TRD.md, and UI_UX_AUDIT.md
design.md                      Visual design system specification
render.yaml                    Optional Render Blueprint template
```

## Current limitations and roadmap

GlassCRM is intentionally scoped as a single-workspace private preview today. Before public multi-tenant SaaS launch, key planned milestones include:

- **Phase 0 (Hardening):** Actor attribution in CRM audit events, streaming body-size `413` handling on `/api/auth/*`, `URIError`/UUID validation, `csvCell()` unit tests, and removing the unused `@fontsource-variable/manrope` package.
- **Phase 1 (Multi-tenant core):** Organizations, memberships/RBAC, `organization_id` + PostgreSQL RLS isolation, normalized columns (`NUMERIC(14,2)` money, immutable `closed_at`), server-side pagination, optimistic concurrency, and proxy-aware per-account throttling.
- **Phase 2–5 (SaaS & CRM depth):** Transactional email (verification, password resets, invitations, contact form), public signup + legal pages, payment/subscription integration, notes/tasks/CSV import, and MFA/SSO.

See [docs/PRD.md](docs/PRD.md), [docs/CRD.md](docs/CRD.md), and [docs/TRD.md](docs/TRD.md) for the complete audit findings, acceptance criteria, and technical specifications.
