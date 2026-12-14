# GlassCRM

A focused, self-hosted sales CRM for small sales teams, built with React 19, TypeScript, a pure Node.js HTTP server, **Neon PostgreSQL**, and self-managed **Better Auth**. Leads, deals, settings, activity logs, users, sessions, and login rate limits are stored in PostgreSQL — no runtime SQLite database or persistent Render disk is required.

> **Status: Private preview.** Workspace creation, email invitations, and optional verified public signup are supported. Subscriptions are planned.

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
| `/app#/billing`    | Capabilities | Truthful summary of installed workspace capabilities with no checkout or paid-plan claims                                                       |
| `/app#/superadmin` | Superadmin   | Protected platform overview: account/session/record totals, DB/auth health, 25/page user directory, session revocation, and recent activity     |
| Shell              | Navigation   | Global search (leads & deals), `New lead` shortcut, recent activity popover (last 50 events), accessible mobile drawer, and sign-out            |

**Data integrity and reporting notes:**

- Foreign keys (`ON DELETE RESTRICT`) prevent deleting a lead that still has linked deals.
- Lead, deal, and settings mutations write audit entries to `crm_events` inside the same PostgreSQL transaction.
- CSV exports prepend UTF-8 BOM, escape double quotes, and neutralize formula-leading characters (`=`, `+`, `-`, `@`, `\t`, `\r`).
- Revenue and win rate use the recorded deal close date. Older closed records fall back to their last update timestamp until migrated or edited. Lead, open-deal, and stage counts reflect the current workspace.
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
- Sign in: **http://localhost:3000/login**
- Sample workspace: **http://localhost:3000/demo**

Vite proxies `/api` to the backend on port `3001`. Use the configured `CRM_ORIGIN` hostname consistently — non-`GET` `/api/*` requests from any other origin return `403`. Startup runs additive schema migrations before opening the port, then bootstraps the first administrator only when `crm_administrator` is empty.

> **Security note:** `.env` and `.env.*` (except `.env.example`) are ignored by Git. Never prefix `DATABASE_URL`, `BETTER_AUTH_SECRET`, or administrator credentials with `VITE_`. No Gemini API key is required.

## First pilot

The workspace setup panel offers a name, lead creation, CSV import, and a sample-data demo. The demo uses fictional records without calling the CRM API. Import accepts a comma-separated file with a header and up to 500 leads per upload, maps the columns, and skips duplicate emails.

The original pilot provisioning command uses `CRM_RESET_EMAIL_FROM` and a sendmail-compatible transport. Workspace owners and admins can also invite teammates by email from the Team page. The default executable is `/usr/sbin/sendmail`; set `CRM_SENDMAIL_PATH` if your host supplies a different path. Bootstrap the workspace by starting the backend once, then run the following from an operator terminal:

```bash
node --env-file=.env.local --import tsx server/invite.ts person@example.com
```

For a deployed environment with environment variables already loaded, use `npm run admin:invite -- person@example.com`. The recipient follows the link to set a password and gets CRM access to the existing shared workspace. Pilot invitations grant the Member role in the original workspace. Use the Team page to grant an existing account access to another workspace.

## Team and workspaces

Open **Team & workspaces** to create a workspace or add an existing account by email. Owners can grant Admin, Member, or Viewer access. Admins manage members and viewers and edit settings. Members can work on CRM records. Viewers have read-only CRM access. Use the sidebar to switch workspaces.

Leads, deals, and follow-ups can be assigned to teammates. Use the Assignment filter to see your work or unassigned records. Workspace audit entries retain the identity of the acting user. Record edits from the browser use a version check to prevent overwriting a more recent edit.

## Email invitations and verified signup

- **Team invitations.** In **Team & workspaces → Invite a teammate**, enter their email and select their role. Owners can invite admins, members, and viewers. Admins can invite members and viewers. The recipient uses a one-time link that expires after an hour. Team managers can revoke pending invitations.
- **Public signup.** Configure the settings below and restart the API. Customers open `/join`, request a verification email, follow the link, and set their name, password, and workspace name. GlassCRM records the terms and privacy acceptance and creates the verified account and its owner membership together.
- **Email delivery.** Set a verified `CRM_ACCOUNT_EMAIL_FROM` with `RESEND_API_KEY`. The account sender defaults to `CRM_INTAKE_EMAIL_FROM`. If `CRM_ACCOUNT_EMAIL_FROM` and `CRM_SENDMAIL_PATH` are both set, account emails use that sendmail transport. Password recovery also uses this transport unless a separate `CRM_RESET_EMAIL_FROM` is configured. Use a reachable HTTPS `CRM_ORIGIN` outside local testing.
- **Enable public signup.** Set `CRM_PUBLIC_SIGNUP=true`, `CRM_TERMS_URL`, and `CRM_PRIVACY_URL` to the approved public policy URLs. Production requires HTTPS for both. Signup stays closed by default. Email invitations are available whenever account mail is configured.

Workspace CRM queries use PostgreSQL row-level security under the `glasscrm_workspace` role. Each transaction sets its workspace ID locally, which works with connection pooling and clears the context when the transaction ends. The database role applying migrations must own the CRM tables and be able to create or grant the workspace role. Platform administration, signup, and mail queue dispatch perform their own privileged operations outside that scoped role.

## Website inquiries and booking

Set `RESEND_API_KEY` and `CRM_INTAKE_EMAIL_FROM` to an address on your verified sender domain. Restart GlassCRM and turn on **Accept website inquiries** in Settings. Open the inquiry link from Settings in the workspace receiving the leads, then share that link with prospects. To record campaign attribution, add a source such as `?source=facebook-ads` or `?utm_source=facebook`. The dashboard counts leads by original source and shows the highest-volume inquiry campaigns. Open **Tags** to create an audience before assigning leads, then use **Add leads** or **Assigned leads** to manage membership. The source and tag filters on Leads also apply to CSV export. The workspace logs the inquiry and queues a transactional email asking about the prospect’s needs, budget, and timeline. The prospect answers these questions on the private booking page before selecting a time. GlassCRM saves the answers under **Pre-call answers** in the lead and linked deal activity histories, even if the prospect hasn’t booked yet. The first booking attaches to an open deal for that lead or creates a deal in New.

The inquiry form collects a phone number with its country code and saves the international number to the lead. In **Settings → Lead capture and booking**, pick **Phone call**, **Video call**, or **In person**, and enter the link or address where applicable. The booking page and confirmation email show the joining details for new bookings. Open an existing booked lead or deal to add or change joining details and optionally email the update. Open a future appointment to reschedule or cancel it and optionally notify the prospect. After the scheduled start, record attendance or a no-show and optionally schedule a follow-up. New bookings schedule a reminder up to 24 hours before the appointment. Booked appointments are listed under **Dashboard → Upcoming meetings** and **Follow-ups → Today or Upcoming**.

Appointments last 30 minutes, are offered on weekdays up to 14 days out, and are shown in the visitor's local time. Set `CRM_BOOKING_HOURS_UTC` to comma-separated UTC start hours. The starter calendar tracks its own bookings. Repeated submissions for the same email are deduplicated. After a prospect saves pre-call answers, GlassCRM sends one reminder with their booking link after 24 hours if they haven’t booked and the link is still valid. Booking cancels a pending reminder.

For delivery receipts, configure the Resend endpoint at your public HTTPS app's `/api/webhooks/resend` and set `RESEND_WEBHOOK_SECRET`. Subscribe to `email.delivered`, `email.bounced`, `email.suppressed`, and `email.failed`. **Sent to email provider** means the provider accepted the send request. **Delivered to receiving mail server** comes from the signed webhook. The lead activity timeline shows both. The origin used in booking links is `CRM_ORIGIN`, so use a publicly reachable origin when inviting real prospects.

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

- **Verified signup:** The direct Better Auth sign-up route stays disabled. The optional public `/join` flow verifies email before creating an account. Creating a Better Auth `"user"` row alone does not grant CRM access — workspace API requests require access to the selected workspace. Email matching alone never promotes an existing account.
- **Role escalation rules:** A fresh deployment grants its first bootstrap administrator both `crm_administrator` and `crm_superadmins`. Existing or SQLite-imported accounts require explicit operator provisioning; schema migrations never grant the superadmin role.
- **Superadmin dashboard (`/app#/superadmin`):** Protected by a database-backed `role === "superadmin"` check on every request. Allows revoking sessions for any account while preserving the acting session and recording an audit event. Password hashes, session tokens, and secrets are never returned.
- **Sessions & sign-in UX:** Sessions are hard-capped at **8 hours** on the server (`updateAge: 1h`). The sign-in form includes `Show`/`Hide` password and an unchecked-by-default `Remember me` toggle (persistent cookie `Max-Age=28800` when checked; browser-session cookie when unchecked). Passwords are never saved in browser storage.
- **Cookies & revocation:** Cookies are `HttpOnly` and `SameSite=Strict`, plus `Secure` in production. Session cookie caching is disabled so sign-out, password rotation, and superadmin revocation invalidate access immediately.
- **Rate limiting:** The database allows up to 10 sign-in requests and five password-reset requests per email in a 15-minute window. Account buckets use a keyed hash of the normalized email. Better Auth also applies a separate per-IP limit. On Vercel, the app uses the platform-provided `x-vercel-forwarded-for` header; standalone Node uses the socket peer.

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

## Deploy on Vercel with Neon

The Vercel project serves the Vite site from `dist` and routes CRM API requests through the Node.js function in `api/handler.ts`. The Function does not apply migrations at startup. Run `npm run db:migrate` against the intended database before releasing a build, using a direct Neon connection. Apply the initial administrator bootstrap on a new database before opening the workspace.

- Set `CRM_ORIGIN` to the exact public HTTPS site origin. Set production `DATABASE_URL` and `BETTER_AUTH_SECRET` in Vercel. Keep database and mail credentials server-only.
- Configure `RESEND_API_KEY` and a verified `CRM_ACCOUNT_EMAIL_FROM` for account invitations and recovery. Use `CRM_INTAKE_EMAIL_FROM` to enable prospect emails. Leave public signup closed until the approved policies are published and both URLs are set. Verify signup, role-specific invitations, and password reset with a real test inbox before opening registration.
- Functions have no permanent mail worker. Set a strong `CRON_SECRET` and schedule authenticated GET requests to `/api/ops/process-mail` at your intended email-processing interval. It accepts `Authorization: Bearer <CRON_SECRET>` and processes up to five queued messages per invocation. Verify your hosting plan supports the required scheduling frequency before relying on timed reminders.
- Run `node scripts/check-production.mjs` to check public routes, API health, Neon readiness, and enrollment configuration. In GitHub Actions, the **Production smoke check** runs manually or twice an hour after setting the `GLASSCRM_PRODUCTION_URL` repository variable and merging the workflow. Review the run results and Vercel's production logs. The API emits structured request metadata such as status and duration while omitting request bodies and query strings.
- For a Neon recovery drill, take a snapshot of the intended production branch and restore it into a separate branch. Compare CRM table and row counts and test a read from the restored database. Record the snapshot, restore branch, results, and any limits of the evidence. Keep the production branch as the default throughout the drill.

## Deploy on Render with Neon

Deploy one **Node web service** serving both the prerendered site/SPA and API from one HTTPS origin. See `render.yaml` for the optional Blueprint template.

- **Runtime:** Node 24
- **Region:** Virginia (near Neon in AWS `us-east-1`)
- **Build command:** `npm ci --include=dev && npm run build`
- **Start command:** `npm start`
- **Health check:** `GET /api/health` confirms startup without waking Neon. `GET /api/ready` checks PostgreSQL and returns HTTP 503 when the database is unavailable.
- **Persistent disk:** Not required

Set `NODE_ENV=production`, `CRM_HOST=0.0.0.0`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `CRM_ADMIN_EMAIL`, and `CRM_ADMIN_PASSWORD` in Render's Environment settings. Keep `BETTER_AUTH_SECRET` stable across deploys. When using a custom domain, set `CRM_ORIGIN=https://your-domain.example` (and `PUBLIC_SITE_URL` if canonical links should match at build time).

Startup applies Better Auth's PostgreSQL schema plus the SQL migrations in `migrations/` under a Neon-pooler-safe transaction advisory lock before accepting requests. Production responses include strict CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `HSTS`, and `X-Robots-Tag: noindex, nofollow` on `/app`. `SIGTERM`/`SIGINT` drain active requests and close the PostgreSQL pool.

Static-only hosting of `dist/` cannot serve the authenticated API.

## Commands and testing

| Command                              | Purpose                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| `npm run dev`                        | Start Vite dev server on `127.0.0.1:3000` (proxies `/api` → `:3001`)           |
| `npm run dev:server`                 | Start backend with `.env.local` on port `3001`                                 |
| `npm start`                          | Start backend using process environment variables                              |
| `npm run build`                      | Run `typecheck`, Vite dual-entry production build, and `scripts/prerender.tsx` |
| `npm run preview`                    | Preview built Vite output locally (static assets only; no API)                 |
| `npm run db:migrate`                 | Apply Better Auth and CRM SQL migrations idempotently                          |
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

GlassCRM is in private preview. The workspace API uses server-side membership checks, scoped queries, database constraints and PostgreSQL row-level security. Large-workspace pagination, tag-based campaigns, subscriptions, and production backup and restore verification remain future work.

See [docs/PRD.md](docs/PRD.md), [docs/CRD.md](docs/CRD.md), and [docs/TRD.md](docs/TRD.md) for the complete audit findings, acceptance criteria, and technical specifications.
