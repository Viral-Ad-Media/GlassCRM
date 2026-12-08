# GlassCRM — Technical Requirements Document (TRD)

| Field              | Value                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| **Product**        | GlassCRM                                                                                                               |
| **Owner**          | Viral Ad Media (`viraladmedia/GlassCRM`)                                                                               |
| **Document Type**  | Technical Requirements Document (Architecture, Data/API Specs, Security Model & Target SaaS Blueprint)                 |
| **Product Status** | Private Preview (single administrator workspace)                                                                       |
| **Audited Commit** | `c9560ef` (`main`, committed `2026-11-12`, post-junk cleanup)                                                          |
| **Last Updated**   | `2026-12-08`                                                                                                           |
| **Related Docs**   | [PRD](PRD.md) · [CRD](CRD.md) · [UI/UX Audit](UI_UX_AUDIT.md) · [Design System](../design.md) · [README](../README.md) |

---

## 1. Purpose & Scope

This Technical Requirements Document specifies the **engineering implementation, protocols, invariants, security controls, build/test pipelines, and target multi-tenant technical blueprint** for GlassCRM.

- **As-Built Specification (Sections 2–9):** Authoritative technical contract derived directly from commit `c9560ef` (with unused legacy files `components/ui/Button.tsx`, `components/ui/Card.tsx`, and `metadata.json` removed).
- **Phase 0 Hardening & Target Multi-Tenant Architecture (Section 10):** Engineering specifications for addressing verified audit findings (`A-01`–`A-22`) and migrating safely to a multi-tenant SaaS architecture with PostgreSQL Row-Level Security (RLS).

---

## 2. System Architecture & Runtime Topology

### 2.1 Execution Modes

| Mode                  | Frontend Origin                                                                           | API Process                                           | Static File Serving                                                                                | TLS / Secure Cookies                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Local Dev**         | Vite (`http://127.0.0.1:3000`, accessed as `http://localhost:3000` matching `CRM_ORIGIN`) | `npm run dev:server` (`127.0.0.1:3001`, `.env.local`) | Vite plugin SSR-renders marketing pages & rewrites `/app` → `/app.html`; proxies `/api` → `:3001`. | Optional DB TLS; `Secure` cookie off.                                                       |
| **Production**        | Single Node service (`CRM_ORIGIN` or `RENDER_EXTERNAL_URL`, HTTPS)                        | `npm start` (`0.0.0.0:$PORT`)                         | `server/index.ts` serves prerendered HTML and Vite bundles from `dist/`.                           | DB TLS required (`require`/`verify-full`); `Secure` cookie + HSTS on.                       |
| **Integration Tests** | Spawned ephemeral HTTP ports (`3219`, `3220`, `3221`)                                     | Spawned `tsx server/index.ts`                         | Tested in `production.test.ts` with `NODE_ENV=production`.                                         | Ephemeral self-signed RSA-2048 OpenSSL cert on `embedded-postgres` (`sslmode=verify-full`). |
| **Playwright E2E**    | `http://127.0.0.1:3000` (`npm run dev`)                                                   | `tests/browser-server.ts` on `:3001`                  | Vite dev server proxy.                                                                             | Local TLS DB; `NODE_ENV=test`.                                                              |

### 2.2 Server Startup & Shutdown Sequence

```mermaid
sequenceDiagram
  participant Proc as Node Process (server/index.ts)
  participant RT as server/runtime.ts
  participant Mig as server/migrate.ts
  participant Boot as server/bootstrap.ts
  participant PG as Neon PostgreSQL
  participant HTTP as node:http Server

  Proc->>RT: runtime()
  RT->>RT: Validate CRM_ORIGIN / RENDER_EXTERNAL_URL (exact origin; HTTPS in prod)
  RT->>PG: createPool() (max: 5, connectTimeout: 10s, idleTimeout: 30s)
  RT->>RT: createAuth(pool, origin, BETTER_AUTH_SECRET >= 32 chars)
  Proc->>Mig: migrate(pool, auth)
  Mig->>PG: BEGIN + pg_advisory_xact_lock(62449751)
  Mig->>PG: Better Auth compileMigrations() SQL
  Mig->>PG: migrations/001-crm.sql + migrations/002-superadmins.sql
  Mig->>PG: Seed crm_settings (id=1) ON CONFLICT DO NOTHING + COMMIT
  Proc->>Boot: bootstrap(pool)
  alt crm_administrator (id=1) absent
    Boot->>PG: BEGIN + pg_advisory_xact_lock(62449752)
    Boot->>PG: Abort if email already exists in "user"
    Boot->>PG: Insert "user", credential account, crm_administrator, crm_superadmins + COMMIT
  end
  Proc->>HTTP: listen(PORT, CRM_HOST) (requestTimeout=15s, headersTimeout=15s, maxHeadersCount=64)
  Note over Proc,PG: On SIGTERM / SIGINT: server.close() -> pool.end() -> exit(0) (10s unref force exit(1))
```

### 2.3 HTTP Request Pipeline (`server/index.ts`)

Every incoming request flows through the following ordered checks:

1. **Client IP Normalization:** Overwrite `req.headers["x-glasscrm-client-ip"] = req.socket.remoteAddress ?? "127.0.0.1"`.
2. **Security Headers:** Apply `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Content-Security-Policy`, and (in production) `Strict-Transport-Security`.
3. **Static vs. API Routing:**
   - Non-`/api/*` in non-production → `404 { error: "Use the Vite frontend on port 3000" }`.
   - Non-`/api/*` in production → allow only `GET`/`HEAD` (`405` otherwise); map explicit routes (`/`, `/app`, `/product`, `/pricing`, `/contact`, with/without trailing slash); add `X-Robots-Tag: noindex, nofollow` on `/app`, `/app/`, `/app.html`; canonicalize via `resolve(dist, "." + decodeURIComponent(...))` and verify `target.startsWith(dist + sep)` and `isFile()`; serve with MIME type and `Cache-Control`.
4. **Health Probe Bypass:** `GET /api/health` returns `200 { ok: true }` immediately without Origin validation, authentication, or DB query.
5. **CSRF Origin Check:** Any `/api/*` request with `req.method !== "GET"` where `req.headers.origin !== origin` → `403 { error: "Invalid request origin" }`.
6. **Auth Delegation:** `/api/auth/*` enforces `Number(req.headers["content-length"] ?? 0) <= 32768` (`413` otherwise), then delegates to Better Auth's `toNodeHandler(auth)`.
7. **Session Verification:** `auth.api.getSession({ headers: fromNodeHeaders(req.headers) })`; missing/expired session → `401 { error: "Please sign in" }`.
8. **Role Resolution:** Single DB query `store.role(session.user.id)` returning `"superadmin" | "administrator" | null`.
9. **Superadmin Gate:** `/api/superadmin` and `/api/superadmin/*` require `role === "superadmin"` (`403` otherwise).
10. **Workspace Gate:** All remaining CRM routes require `role !== null` (`403` otherwise).
11. **Validation & Transactional Execution:** Parse JSON body (must start with `application/json`, streaming cap `32,768` bytes) → strict Zod parse → `Store` / `SuperadminStore` transaction → JSON response with `Cache-Control: no-store`.
12. **Centralized Error Mapping:** Convert known errors to `400`/`404`; log unexpected errors via `console.error("Request failed", error)` and return generic `500 { error: "Request failed. Try again." }`.

---

## 3. Codebase Module Inventory

Post-cleanup repository structure (**79 core baseline files** + 3 new specs in `docs/`):

| Path                             | Role / Primary Exports                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`                     | Marketing entry HTML (`marketing/marketing.css`, `scripts/legacy-route.ts`, `<!--marketing-content-->`).                        |
| `app.html`                       | Workspace SPA entry HTML (`noindex,nofollow`, `#root`, `/index.tsx`).                                                           |
| `index.tsx`                      | React 19 `createRoot` mount wrapping `<App />` in `React.StrictMode`.                                                           |
| `App.tsx`                        | `HashRouter`, skip link, `Sidebar`, `Header`, lazy route chunks, fallback `<Navigate to="/" />`.                                |
| `workspace.tsx`                  | `api<T>()`, `WorkspaceProvider`, `useWorkspace()`, sign-in UI, dark-mode `matchMedia` listener.                                 |
| `auth-client.ts`                 | `authClient = createAuthClient({ fetchOptions: { credentials: "same-origin" } })`.                                              |
| `shared.ts`                      | Zod schemas (`leadInput`, `dealInput`, `settingsInput`), `stageIds`, `stages`, `currency()`, `metrics()`, shared TS types.      |
| `index.css`                      | Tailwind CSS v4 import, `@theme inline` token bindings, `.dark` overrides, workspace component styles.                          |
| `components/Editor.tsx`          | Native `<dialog>` modal form for creating and editing leads and deals.                                                          |
| `components/Header.tsx`          | Sticky header: mobile drawer trigger, `workspaceName`, global search, `New lead`, `<details>` Activity log.                     |
| `components/Sidebar.tsx`         | Fixed desktop / slide-over mobile navigation drawer with `inert`, `Escape` handling, conditional Superadmin link, Sign out.     |
| `pages/Dashboard.tsx`            | KPI grid, 7/30/365-day selector, Recharts daily won-value & stage volume bar charts, text data lists.                           |
| `pages/Leads.tsx`                | `csvCell()`, status filter, 20/page client pagination, filtered CSV export, sticky-column table, CRUD wiring.                   |
| `pages/Pipeline.tsx`             | Six-stage Kanban board, drag-and-drop handlers, accessible `<select>` stage move, auto probability (`won=100`, `lost=0`).       |
| `pages/Settings.tsx`             | Workspace name, support email metadata, and `light`/`dark`/`system` appearance form.                                            |
| `pages/Billing.tsx`              | Static informational "Workspace capabilities" view (no billing/checkout).                                                       |
| `pages/Superadmin.tsx`           | Role-guarded platform overview: KPI totals, workspace health, 25/page user directory, inline session revocation, recent events. |
| `marketing/MarketingSite.tsx`    | Shared marketing shell (`header`, mobile `<details>` menu, `footer`) and `marketingMetadata` map.                               |
| `marketing/Home.tsx`             | `/` — Hero + responsive pipeline capture, workflow `<dl>`, dark reporting showcase, FAQs, CTA.                                  |
| `marketing/Product.tsx`          | `/product` — Product tour, pipeline/leads/reporting captures with mobile detail crops, FAQs.                                    |
| `marketing/Pricing.tsx`          | `/pricing` — Private-preview access ledger with explicit non-pricing copy and FAQs.                                             |
| `marketing/Contact.tsx`          | `/contact` — Prefilled `mailto:viraladmediacontent@gmail.com` CTA, prompt questions, FAQs.                                      |
| `marketing/marketing.css`        | Shared marketing layout, typography, button, dark section, disclosure, and responsive rules.                                    |
| `marketing/pricing.css`          | Pricing page grid layout and focus/active enhancements.                                                                         |
| `styles/tokens.css`              | Single source of truth for light & dark `oklch()` color tokens, spacing, type scale, radii, motion, z-index.                    |
| `styles/base.css`                | Reset, focus ring, responsive container/gutters, reduced-motion guard, print/table utilities.                                   |
| `styles/fonts.css`               | `@font-face` declaration for self-hosted `Manrope` variable WOFF2 (`200 800`, `swap`).                                          |
| `scripts/prerender.tsx`          | Build-time SSR rendering of 4 marketing routes + canonical/OG tags + `robots.txt` + `sitemap.xml`.                              |
| `scripts/legacy-route.ts`        | Redirects legacy root hash routes (`#/`, `#/pipeline`, `#/leads`, `#/settings`, `#/billing`) to `/app`.                         |
| `server/index.ts`                | Pure `node:http` server, static asset serving, security headers, CSRF check, REST & auth router, shutdown.                      |
| `server/runtime.ts`              | Origin resolution and validation + creates `{ pool, auth, origin }`.                                                            |
| `server/database.ts`             | `createPool()` (protocol & prod TLS validation) and `transaction<T>()` helper.                                                  |
| `server/auth.ts`                 | `createAuth()` — Better Auth setup, legacy scrypt verifier, 8h cap hook, DB rate limiter.                                       |
| `server/migrate.ts`              | Transaction-locked migration runner (Better Auth SQL + `001-crm.sql` + `002-superadmins.sql` + default settings).               |
| `server/migrate-cli.ts`          | Standalone CLI entrypoint for `npm run db:migrate`.                                                                             |
| `server/bootstrap.ts`            | Transaction-locked first-start admin + superadmin seeding.                                                                      |
| `server/store.ts`                | `Store` class (`event`, `role`, `authorize`, `snapshot`, `save`, `remove`, `settings`).                                         |
| `server/superadmin.ts`           | `superadminInput`, `provisionSuperadmin()`, `SuperadminStore` (`overview`, `revokeSessions`).                                   |
| `server/provision-superadmin.ts` | Standalone CLI entrypoint for `npm run admin:provision-superadmin`.                                                             |
| `server/reset-password.ts`       | Standalone CLI entrypoint for `npm run admin:reset-password`.                                                                   |
| `server/import-sqlite.ts`        | Read-only `node:sqlite` legacy database importer with SHA-256 idempotency.                                                      |
| `migrations/001-crm.sql`         | Core CRM tables, foreign keys, singleton checks, and indexes.                                                                   |
| `migrations/002-superadmins.sql` | `crm_superadmins` explicit grant table.                                                                                         |
| `vite.config.ts`                 | Dual-entry Rollup config (`marketing`, `app`), `charts` chunk, Tailwind v4 plugin, dev SSR middleware.                          |
| `render.yaml`                    | Render web service Blueprint (`node` 24, `virginia`, `free`, `/api/health`).                                                    |
| `.github/workflows/ci.yml`       | GitHub Actions CI: format, lint, typecheck, build, unit/API tests, `npm audit`, Playwright E2E.                                 |
| `playwright.config.ts`           | Chromium E2E config (`workers: 1`, `1280×800`, auto-spawned Vite + `browser-server.ts`).                                        |
| `eslint.config.js`               | ESLint 10 flat config (`@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`).                                         |
| `tsconfig.json`                  | Strict ES2022 bundler config (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`).                    |

_(Note: `.hallmark/` retains Hallmark v2.0.0 audit logs; `public/` holds `favicon.svg`, `fonts/manrope-latin-wght-normal.woff2`, `fonts/OFL.txt`, and 5 product PNG captures totaling ~171 KB.)_

---

## 4. Data Architecture & Persistence Specification

### 4.1 PostgreSQL Connection Pool (`server/database.ts`)

| Parameter                  | Value / Rule                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------- |
| Supported protocols        | `postgres:`, `postgresql:`                                                                |
| Production TLS check       | `sslmode` query param must be `require` or `verify-full` when `NODE_ENV === "production"` |
| `max` connections          | `5`                                                                                       |
| `connectionTimeoutMillis`  | `10000` (10 s)                                                                            |
| `idleTimeoutMillis`        | `30000` (30 s)                                                                            |
| Pool error handler         | Logs `"A database connection failed"` (never prints connection URL)                       |
| Neon pooling compatibility | Transaction-scoped advisory locks (`pg_advisory_xact_lock`) — no session-level locks      |

### 4.2 Exact SQL Schema (`migrations/`)

#### `migrations/001-crm.sql`

```sql
CREATE TABLE IF NOT EXISTS crm_leads (
  id UUID PRIMARY KEY,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS crm_deals (
  id UUID PRIMARY KEY,
  lead_id UUID NOT NULL REFERENCES crm_leads(id) ON DELETE RESTRICT,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS crm_deals_lead_idx ON crm_deals(lead_id);

CREATE TABLE IF NOT EXISTS crm_settings (
  id INTEGER PRIMARY KEY CHECK(id=1),
  data JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS crm_administrator (
  id INTEGER PRIMARY KEY CHECK(id=1),
  user_id TEXT NOT NULL UNIQUE REFERENCES "user"(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS crm_events (
  id UUID PRIMARY KEY,
  action TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS crm_events_timestamp_idx ON crm_events(timestamp DESC);

CREATE TABLE IF NOT EXISTS crm_imports (
  id TEXT PRIMARY KEY,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### `migrations/002-superadmins.sql`

```sql
CREATE TABLE IF NOT EXISTS crm_superadmins (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE RESTRICT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### Better Auth Managed Tables

Generated idempotently via `getMigrations(auth.options).compileMigrations()`:

- `"user"` (`id`, `name`, `email`, `"emailVerified"`, `image`, `"createdAt"`, `"updatedAt"`)
- `account` (`id`, `"accountId"`, `"providerId"`, `"userId"`, `password`, `"createdAt"`, `"updatedAt"`, ...)
- `session` (`id`, `"userId"`, `token`, `"expiresAt"`, `"ipAddress"`, `"userAgent"`, `"createdAt"`, `"updatedAt"`)
- `verification`
- `"rateLimit"` (database-backed auth rate limiter storage)

### 4.3 JSONB Document Contracts & Validation (`shared.ts`)

All input schemas call `.strict()` to reject unexpected fields.

- **`Lead` (`crm_leads.data`):**
  - `id`: UUID string (server-assigned on `POST`, preserved on `PUT`)
  - `name`: trimmed string, `1..200` chars
  - `company`: trimmed string, `1..200` chars
  - `email`: Zod `z.email()`, max `254` chars
  - `status`: `"New" | "Contacted" | "Qualified" | "Unqualified"`
  - `value`: finite JS `number`, `0 <= value <= 1e12`
  - `createdAt`, `updatedAt`: ISO-8601 UTC strings
- **`Deal` (`crm_deals.data`):**
  - `id`: UUID string
  - `leadId`: UUID string (must match existing `crm_leads.id`, duplicated into relational `lead_id` column)
  - `title`: trimmed string, `1..200` chars
  - `value`: finite JS `number`, `0 <= value <= 1e12`
  - `stageId`: `"new" | "qualified" | "proposal" | "negotiation" | "won" | "lost"`
  - `probability`: integer, `0..100`
  - `createdAt`, `updatedAt`: ISO-8601 UTC strings
- **`Settings` (`crm_settings.data`, singleton `id = 1`):**
  - `workspaceName`: trimmed string, `1..200` chars (default `"My Workspace"`)
  - `supportEmail`: `""` or valid email ≤ `254` chars (default `""`)
  - `appearance`: `"light" | "dark" | "system"` (default `"system"`)

### 4.4 Locking & Transaction Invariants

| Operation                          | Lock / Isolation Mechanism                                                                                       |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `migrate()`                        | `BEGIN` + `pg_advisory_xact_lock(62449751)`                                                                      |
| `bootstrap()`                      | `BEGIN` + `pg_advisory_xact_lock(62449752)`                                                                      |
| `import-sqlite.ts`                 | `BEGIN` + `pg_advisory_xact_lock(62449752)` (serialized against `bootstrap()`)                                   |
| `provisionSuperadmin()`            | `BEGIN` + `pg_advisory_xact_lock(62449753)` + `SELECT ... FOR UPDATE` on `"user"`                                |
| `reset-password.ts`                | `BEGIN` + `SELECT user_id FROM crm_administrator WHERE id=1 FOR UPDATE`                                          |
| `Store.save()` (update)            | `BEGIN` + `SELECT data FROM <table> WHERE id=$1 FOR UPDATE`                                                      |
| `Store.save()` (deal)              | `SELECT id FROM crm_leads WHERE id=$1 FOR KEY SHARE` (prevents concurrent lead delete)                           |
| `Store.remove()` (lead)            | Catches PG error codes `23503` (`foreign_key_violation`) & `23001` (`restrict_violation`)                        |
| `SuperadminStore.overview()`       | Single SQL `WITH` CTE statement yielding snapshot-consistent totals, directory (25/page), and 20 events          |
| `SuperadminStore.revokeSessions()` | `BEGIN` + `SELECT email FROM "user" WHERE id=$1 FOR UPDATE` + `DELETE FROM session WHERE "userId"=$1 AND id<>$2` |

### 4.5 Legacy SQLite Source Schema (`server/import-sqlite.ts`)

Expects read-only SQLite file (`DatabaseSync(filename, { readOnly: true })`) containing:

- `admin(id INTEGER PRIMARY KEY, email TEXT, password TEXT)` — requires `id=1` and `password` matching `/^[a-f0-9]{32}:[a-f0-9]{128}$/`.
- `records(id TEXT PRIMARY KEY, kind TEXT, data TEXT)` — processes `kind IN ('leads', 'deals', 'settings')`, ordered by `id`.
- `events(id TEXT PRIMARY KEY, action TEXT, timestamp TEXT)` — ordered by `timestamp`.
- **Idempotency fingerprint:** `SHA-256(JSON.stringify({ admin, rows, events }))` stored in `crm_imports(id)`.
- **Password prefixing:** Legacy hashes are stored as `legacy:<salt>:<hash>` in Better Auth `account.password` and verified via `node:crypto` `scrypt(password, salt, 64)` + `timingSafeEqual`.

---

## 5. API, Auth & Static Delivery Specifications

### 5.1 Better Auth Configuration (`server/auth.ts`)

| Option                                            | Value                                         |
| ------------------------------------------------- | --------------------------------------------- |
| `baseURL` / `trustedOrigins`                      | `origin` / `[origin]`                         |
| `basePath`                                        | `"/api/auth"`                                 |
| `emailAndPassword.enabled`                        | `true`                                        |
| `emailAndPassword.disableSignUp`                  | `true`                                        |
| `emailAndPassword.minPasswordLength`              | `12`                                          |
| `emailAndPassword.maxPasswordLength`              | `1024`                                        |
| `session.expiresIn`                               | `28800` (8 hours)                             |
| `session.updateAge`                               | `3600` (1 hour sliding refresh window)        |
| `session.cookieCache.enabled`                     | `false`                                       |
| `databaseHooks.session.create.before`             | Clamps `expiresAt = min(expiresAt, now + 8h)` |
| `advanced.defaultCookieAttributes.sameSite`       | `"strict"`                                    |
| `advanced.database.validateSchema`                | `false`                                       |
| `advanced.useSecureCookies`                       | `process.env.NODE_ENV === "production"`       |
| `advanced.ipAddress.ipAddressHeaders`             | `["x-glasscrm-client-ip"]`                    |
| `rateLimit.storage`                               | `"database"`                                  |
| `rateLimit.window` / `max`                        | `60` s / `60` requests                        |
| `rateLimit.customRules["/sign-in/email"]`         | `900` s (15 min) / `10` requests              |
| `user.changeEmail.enabled` / `deleteUser.enabled` | `false` / `false`                             |

### 5.2 Session Cookie Matrix

| Mode / `rememberMe` | `HttpOnly` | `SameSite` | `Secure` (dev / prod) | Cookie Persistence (`Max-Age`)              | Server DB TTL Cap     |
| ------------------- | ---------- | ---------- | --------------------- | ------------------------------------------- | --------------------- |
| `rememberMe: false` | `true`     | `Strict`   | `false` / `true`      | Browser-session (omits `Max-Age`/`Expires`) | ≤ 8 hours (`28,800s`) |
| `rememberMe: true`  | `true`     | `Strict`   | `false` / `true`      | Persistent (`Max-Age=28800`)                | ≤ 8 hours (`28,800s`) |

### 5.3 Error Response Mapping (`server/index.ts`)

| Trigger / Exception                               | HTTP Status                        | Response Body Shape                                                  |
| ------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------- |
| Non-`GET`/`HEAD` on static route (prod)           | `405`                              | `{ "error": "Method not allowed" }`                                  |
| Non-`GET` `/api/*` with mismatched `Origin`       | `403`                              | `{ "error": "Invalid request origin" }`                              |
| `/api/auth/*` with `Content-Length > 32768`       | `413`                              | `{ "error": "Request too large" }`                                   |
| Missing / expired / revoked session               | `401`                              | `{ "error": "Please sign in" }`                                      |
| Non-superadmin on `/api/superadmin*`              | `403`                              | `{ "error": "Superadmin access required" }`                          |
| Authenticated user with `role === null`           | `403`                              | `{ "error": "Workspace access is restricted to its administrator" }` |
| `z.ZodError`                                      | `400`                              | `{ "error": "<path>: <message>; ..." }`                              |
| `SyntaxError` (invalid JSON)                      | `400`                              | `{ "error": "Invalid JSON" }`                                        |
| `"Record not found"`                              | `404`                              | `{ "error": "Record not found" }`                                    |
| `"Select an existing lead"`                       | `400`                              | `{ "error": "Select an existing lead" }`                             |
| `"Delete linked deals before deleting this lead"` | `400`                              | `{ "error": "Delete linked deals before deleting this lead" }`       |
| `"JSON required"`                                 | `400`                              | `{ "error": "JSON required" }`                                       |
| `"Request too large"` (non-auth `body()`)         | `400` _(see `A-03`: target `413`)_ | `{ "error": "Request too large" }`                                   |
| Unhandled error (incl. `URIError`, PG `22P02`)    | `500`                              | `{ "error": "Request failed. Try again." }`                          |

### 5.4 Static Asset MIME & Caching Rules (`server/index.ts`)

| Extension | `Content-Type`             | Path Prefix | `Cache-Control`                       |
| --------- | -------------------------- | ----------- | ------------------------------------- |
| `.html`   | `text/html`                | Non-assets  | `no-cache`                            |
| `.js`     | `text/javascript`          | `/assets/*` | `public, max-age=31536000, immutable` |
| `.css`    | `text/css`                 | `/assets/*` | `public, max-age=31536000, immutable` |
| `.svg`    | `image/svg+xml`            | Other       | `no-cache`                            |
| `.png`    | `image/png`                | Other       | `no-cache`                            |
| `.woff2`  | `font/woff2`               | Other       | `no-cache`                            |
| `.xml`    | `application/xml`          | Other       | `no-cache`                            |
| `.txt`    | `text/plain`               | Other       | `no-cache`                            |
| Fallback  | `application/octet-stream` | Other       | `no-cache`                            |

---

## 6. Frontend Architecture & Build Pipeline

### 6.1 Build Command (`npm run build`)

1. `tsc --noEmit` — strict TypeScript check (Vite transpiles without typechecking).
2. `vite build` — dual-entry Rollup bundle:
   - `marketing`: `index.html` → bundles `marketing/marketing.css` + `scripts/legacy-route.ts` (~7 lines JS, zero React runtime in browser).
   - `app`: `app.html` → bundles workspace React SPA with lazy route splits (`Dashboard`, `Pipeline`, `Leads`, `Settings`, `Superadmin`, `Billing`) and `manualChunks: { charts: ["recharts"] }`.
3. `node --import tsx scripts/prerender.tsx`:
   - Resolves `origin` from `PUBLIC_SITE_URL` → `RENDER_EXTERNAL_URL` → `https://glasscrm.onrender.com` (strips trailing slash, validates `new URL(origin).origin === origin`).
   - Injects escaped `<title>`, `<meta name="description">`, `<link rel="canonical">`, `og:*` tags, and `renderToStaticMarkup(<MarketingSite route={route} />)` into `dist/index.html`, `dist/product/index.html`, `dist/pricing/index.html`, and `dist/contact/index.html`.
   - Writes `dist/robots.txt` (`Disallow: /app`, `Disallow: /api/`) and `dist/sitemap.xml`.

### 6.2 Legacy Bookmark Redirect Contract (`scripts/legacy-route.ts`)

Matches `window.location.hash` against:

```regex
^#\/(?:$|pipeline(?:[?]|$)|leads(?:[?]|$)|settings(?:[?]|$)|billing(?:[?]|$))
```

Replaces location with `"/app" + window.location.hash`. `#/superadmin` is intentionally excluded (introduced after `/app`).

### 6.3 Client State Machine (`workspace.tsx`)

- **Boot:** `checking = true` → calls `authClient.getSession()`. If session exists, fetches `/api/workspace` and `/api/session` in parallel (`Promise.all`), hydrating `data`, `profile`, and `email`.
- **Unauthenticated:** Renders full-viewport sign-in `<main>` with email, password + Show/Hide button, unchecked-by-default `Remember me`, inline `role="alert"` error, link to `/` and `/contact`.
- **Authenticated:** Provides `{ data, email, profile, search, setSearch, mutate, logout }`. Every `mutate()` replaces full `data` with returned `Snapshot`.
- **Expiry Bus:** Any `401` inside `api()` emits `window.dispatchEvent(new Event("session-expired"))`, resetting `email`, `profile`, and `data` to empty defaults.
- **Theming:** `useEffect` subscribes to `window.matchMedia("(prefers-color-scheme: dark)")` and toggles `document.documentElement.classList.toggle("dark", ...)`.

### 6.4 Design Token & CSS Layering

- `styles/tokens.css` defines `oklch()` palettes for light (`--color-paper`, `--color-paper-2`, `--color-paper-3`, `--color-cotton`, `--color-ink`, `--color-muted`, `--color-rule`, `--color-accent`, `--color-accent-2`, `--color-focus`, `--color-error`, `--color-success`, `--color-board`) and dark (`--dark-*`), typography (`--font-display`, `--font-body` = `Manrope`), fluid clamp scales, spacing (`--space-3xs`..`--space-4xl`), motion curves/durations, radii, shadows, and z-index layers.
- Marketing entry loads `fonts.css` → `tokens.css` → `base.css` → `pricing.css` → `marketing.css` (no Tailwind runtime or utility CSS needed on public pages).
- Workspace entry (`index.css`) loads Tailwind v4 (`@import "tailwindcss"`), `fonts.css`, `tokens.css`, `@custom-variant dark (&:where(.dark, .dark *))`, and maps semantic `@theme inline` tokens (`--color-canvas`, `--color-panel`, `--color-content`, `--color-subtle`, `--color-line`, `--color-danger`, `--color-overlay`).

---

## 7. Security Threat Model & Controls Matrix

| Threat / Vector                      | Current Mitigation                                                                                                                                                 | Residual Risk / Remediation Ref                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| **Brute-force password guessing**    | 12–1024 char password policy; Better Auth scrypt hashing; DB rate limit (`10 / 900s` on `/sign-in/email`).                                                         | Shared socket-IP bucket behind Render proxy (`A-01`).                                            |
| **Rate-limit IP spoofing**           | Overwrites `x-glasscrm-client-ip` from `req.socket.remoteAddress` before Better Auth runs.                                                                         | Safe for direct/single-admin; replace with trusted-proxy rightmost-hop parser for SaaS (`A-01`). |
| **CSRF on state-changing routes**    | Exact `Origin === CRM_ORIGIN` check on all non-`GET` `/api/*` + `SameSite=Strict` cookies.                                                                         | Webhook endpoints in Phase 3 will need explicit HMAC verification exemption.                     |
| **XSS / script injection**           | React text escaping; `scripts/prerender.tsx` escapes `&`, `"`, `<`; strict CSP (`script-src 'self'`, `base-uri 'self'`, `form-action 'self'`); `HttpOnly` cookies. | `style-src 'unsafe-inline'` retained for Recharts SVG tooltips.                                  |
| **Clickjacking**                     | `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'`.                                                                                                            | Low.                                                                                             |
| **SQL injection**                    | 100% parameterized `pg` queries (`$1..$N`); `table` variable restricted to `"crm_leads" \| "crm_deals"` union.                                                     | Low.                                                                                             |
| **Path traversal (static files)**    | `resolve(dist, "." + decodeURIComponent(...))` + `target.startsWith(dist + sep)` + `isFile()`.                                                                     | Malformed `%` throws `URIError` → `500` (`A-04`).                                                |
| **Privilege escalation**             | Public signup disabled; DB role check on every request; email match never promotes; migrations never grant `crm_superadmins`.                                      | Missing CLI to revoke superadmin grant (`A-11`).                                                 |
| **Session replay post-logout/reset** | `cookieCache.enabled = false`; immediate `DELETE FROM session` on sign-out, password reset, provision, and revoke.                                                 | Low; add periodic cleanup of expired session rows (`A-09`).                                      |
| **CSV formula injection**            | `csvCell()` prefixes cells matching `/^[\s]*[=+\-@\t\r]/` with `'` and escapes `"` as `""`.                                                                        | Add dedicated unit test (`PRD §8.4`).                                                            |
| **Oversized request DoS**            | 32 KB streaming cap in `body()`; 15s request/header timeouts; `maxHeadersCount = 64`.                                                                              | `/api/auth/*` only inspects `Content-Length` (`A-03`).                                           |
| **Credential / token exposure**      | Superadmin CTE selects explicit non-secret columns; CLIs suppress secret stdout; `.env*` gitignored; zero `VITE_` secrets.                                         | Ensure future structured logs redact `Cookie` / `Authorization` headers.                         |
| **Cross-tenant data leakage**        | N/A today (single workspace).                                                                                                                                      | **Critical** in Phase 1 — enforce `organization_id` + PostgreSQL RLS + cross-tenant tests.       |

---

## 8. Environment Variables & CLI Contracts

### 8.1 Environment Variables

| Variable                              | Scope          | Required                | Default (Dev / Prod)                                     | Validation / Notes                                                                 |
| ------------------------------------- | -------------- | ----------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `DATABASE_URL`                        | Server / CLI   | Yes                     | —                                                        | Valid `postgres:`/`postgresql:` URL; prod requires `sslmode=require\|verify-full`. |
| `BETTER_AUTH_SECRET`                  | Server / CLI   | Yes                     | —                                                        | Minimum 32 chars; generate via `openssl rand -base64 48`; keep stable.             |
| `CRM_ADMIN_EMAIL`                     | Server         | First start only        | —                                                        | Valid email; trimmed & lowercased; ignored once `crm_administrator` exists.        |
| `CRM_ADMIN_PASSWORD`                  | Server / CLI   | First start & reset     | —                                                        | `12..1024` chars; used by `bootstrap()` and `admin:reset-password`.                |
| `CRM_ORIGIN`                          | Server / CLI   | Prod (if no Render URL) | `http://localhost:3000` / `RENDER_EXTERNAL_URL`          | Exact origin (no path/trailing slash); must be `https://` in prod.                 |
| `RENDER_EXTERNAL_URL`                 | Server / Build | Optional                | —                                                        | Injected by Render; fallback for `CRM_ORIGIN` and `PUBLIC_SITE_URL`.               |
| `CRM_HOST`                            | Server         | Optional                | `127.0.0.1`                                              | Set `0.0.0.0` in Render / containers.                                              |
| `PORT`                                | Server         | Optional                | `3001`                                                   | Numeric TCP port; assigned by Render in prod.                                      |
| `NODE_ENV`                            | Server         | Prod: `production`      | unset (`test` in test harness)                           | Gates static serving, HSTS, `Secure` cookies, DB TLS, HTTPS origin.                |
| `PUBLIC_SITE_URL`                     | Build time     | Optional                | `RENDER_EXTERNAL_URL` or `https://glasscrm.onrender.com` | Exact canonical origin for prerendered HTML, `sitemap.xml`, `robots.txt`.          |
| `CRM_SQLITE_PATH`                     | CLI only       | For SQLite import       | —                                                        | Absolute path to source SQLite DB (opened read-only).                              |
| `CRM_SUPERADMIN_EMAIL`                | CLI only       | For provisioning        | —                                                        | Valid email ≤ 254 chars (avoid leading/trailing spaces; see `A-10`).               |
| `CRM_SUPERADMIN_NAME`                 | CLI only       | For provisioning        | —                                                        | Trimmed string `1..200` chars.                                                     |
| `CRM_SUPERADMIN_PASSWORD`             | CLI only       | For provisioning        | —                                                        | `12..1024` chars.                                                                  |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` | Test only      | Optional                | Playwright default binary                                | Passes container-safe Chromium flags (`--no-sandbox`, etc.) when set.              |

### 8.2 Operator CLI Specifications

| Command                              | Script                           | Side Effects                                                                                                                                 | Idempotent?                                                                  |
| ------------------------------------ | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `npm run db:migrate`                 | `server/migrate-cli.ts`          | Runs Better Auth migrations + `001-crm.sql` + `002-superadmins.sql` + default settings.                                                      | Yes                                                                          |
| `npm run db:import-sqlite`           | `server/import-sqlite.ts`        | Imports admin (w/ `legacy:` prefix), leads, deals, settings, events into empty DB. Does **not** grant `crm_superadmins` or copy sessions.    | Yes for exact SHA-256 match; aborts if target populated with different data. |
| `npm run admin:reset-password`       | `server/reset-password.ts`       | Updates `crm_administrator (id=1)` password, deletes its sessions, inserts audit event. Does **not** update standalone superadmins.          | Safe to re-run (rotates password & revokes sessions each run).               |
| `npm run admin:provision-superadmin` | `server/provision-superadmin.ts` | Runs `migrate()`, creates/updates user by email, sets password, grants `crm_superadmins`, revokes that user's sessions, inserts audit event. | Safe to re-run (resets password & revokes sessions each run).                |

---

## 9. Testing, Quality Gates & CI/CD Specification

### 9.1 CI Pipeline (`.github/workflows/ci.yml`)

Triggers on every `push` and `pull_request` (`permissions: contents: read`, `ubuntu-latest`, Node `24`, npm cache):

1. `npm ci`
2. `npm run format:check` (`prettier --check .`)
3. `npm run check` (`eslint .` → `tsc --noEmit` → `vite build` → `scripts/prerender.tsx` → `node --import tsx --test tests/*.test.ts`)
4. `npm audit --audit-level=moderate`
5. `npx playwright install --with-deps chromium`
6. `npm run test:e2e` (`playwright test`, `workers: 1`, requires ports `3000` and `3001`)

### 9.2 Ephemeral TLS PostgreSQL Harness (`tests/helpers.ts`)

- Creates temp dir (`os.tmpdir()/glasscrm-test-*`) and random port (`18000..50000`).
- Generates self-signed RSA-2048 cert with SAN `DNS:localhost,IP:127.0.0.1` via `openssl` (`key.pem` chmod `0600`).
- Launches `embedded-postgres` with `unix_socket_directories=`, `listen_addresses=127.0.0.1`, `ssl=on`.
- Connects with `sslmode=verify-full&sslrootcert=<cert>`, runs `migrate()`, and tears down pool + PG + temp dir on `close()`.

### 9.3 Toolchain & Dependency Constraints

- **Node.js runtime:** `.node-version`, `render.yaml`, and CI pin **Node 24**; `package.json` `engines.node` specifies `>=22.13.0` (required for `node:sqlite`), while `@types/node` is `^22.14.0` (resolved `22.20.5`). Align once Node 24 is enforced uniformly (`A-21`).
- **Security override:** `package.json` `overrides.minimatch: "^11.0.1"` (resolved `11.0.8`) forces a patched version inside the ESLint dependency tree (`A-22`).
- **Pre-build pruning gap:** `render.yaml` `buildCommand` (`npm ci --include=dev && npm run build`) retains devDependencies (`embedded-postgres`, `@playwright/test`) in the deployed container (`A-13`).
- **Unused runtime package:** `@fontsource-variable/manrope` (`5.3.0`) is declared in `dependencies` but never imported at build/runtime because the WOFF2 and `OFL.txt` live directly in `public/fonts/` (`A-16`). _Keep `package.json` and `package-lock.json` updated together when removing it so `npm ci` stays valid._

---

## 10. Phase 0 Hardening & Target Multi-Tenant Technical Blueprint

### 10.1 Phase 0 Engineering Remediation Checklist

| Ticket  | Audit Ref  | Target File(s)                                               | Concrete Change                                                                                                                    |
| ------- | ---------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `T0-01` | `A-02`     | `migrations/003-*.sql`, `server/store.ts`, `server/index.ts` | Add nullable `actor_user_id TEXT REFERENCES "user"(id) ON DELETE SET NULL` to `crm_events`; log record name/title on delete.       |
| `T0-02` | `A-03`     | `server/index.ts`                                            | Enforce streaming 32 KB limit for `/api/auth/*` (handles chunked encoding) and return HTTP `413` for `"Request too large"`.        |
| `T0-03` | `A-04`     | `server/index.ts`                                            | Catch `URIError` from `decodeURIComponent()` → `400`; validate `:id` with `z.string().uuid()`.                                     |
| `T0-04` | `A-05`     | `workspace.tsx`                                              | Parse error response safely when upstream returns non-JSON (`502`/`504` HTML); remove dead `path !== "login"` check (`A-17`).      |
| `T0-05` | `A-10`     | `server/superadmin.ts`                                       | Trim and lowercase `email` prior to `z.email()` validation.                                                                        |
| `T0-06` | `A-09`     | `server/superadmin.ts`                                       | Restrict `revoked` count to unexpired sessions (`AND "expiresAt" > now()`) or purge expired rows separately.                       |
| `T0-07` | `A-12`     | `server/import-sqlite.ts`                                    | Extend empty-target guard to check `crm_superadmins` and `"user"`; validate `Date.parse(data.createdAt)`.                          |
| `T0-08` | `A-16`     | `package.json`, `package-lock.json`                          | Remove unused `@fontsource-variable/manrope` (retain `public/fonts/OFL.txt`) and run `npm install --package-lock-only`.            |
| `T0-09` | `A-19`     | `marketing/Home.tsx`, `index.css`                            | Fix `"The pricing page explains"`; deduplicate `@layer base` input rule; inherit hover bg on sticky lead cells.                    |
| `T0-10` | `PRD §8.4` | `tests/`                                                     | Add `csvCell()` unit tests, non-superadmin `/app#/superadmin` UI denial E2E, malformed URI/UUID tests, and pagination `> 20` test. |

### 10.2 Target Multi-Tenant Data Model (Phase 1 Blueprint)

When evolving from single-workspace to multi-tenant SaaS, normalize core columns out of `JSONB` and add tenant foreign keys plus PostgreSQL Row-Level Security (RLS):

```sql
-- Illustrative target schema (not yet applied)
CREATE TABLE organizations (
  id UUID PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  support_email TEXT NOT NULL DEFAULT '',
  appearance TEXT NOT NULL DEFAULT 'system' CHECK (appearance IN ('light', 'dark', 'system')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organization_memberships (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX org_memberships_user_idx ON organization_memberships(user_id);

-- Every CRM table gains organization_id UUID NOT NULL + composite indexes + NUMERIC(14,2) money + version INT
-- Deals gain closed_at TIMESTAMPTZ (set once when transitioning into won/lost; cleared if reopened)
-- RLS policy template per tenant table (requires non-owner app DB role without BYPASSRLS):
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads FORCE ROW LEVEL SECURITY;
CREATE POLICY leads_tenant_isolation ON leads
  USING (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid);
```

### 10.3 Target API, Concurrency & Rate-Limiting Evolution

- **Tenant-scoped routing:** `/api/orgs/:orgId/leads`, `/api/orgs/:orgId/deals`, `/api/orgs/:orgId/reports?days=30`, `/api/orgs/:orgId/events`, `/api/orgs/:orgId/members`. Set `SET LOCAL app.current_org_id = $1` inside each request transaction after verifying active membership and role.
- **Paginated & delta responses:** Return `{ items, page, pageSize, total }` for lists and the single mutated record `{ lead }` / `{ deal }` for `POST`/`PUT` instead of full-workspace snapshots (`A-06`).
- **Optimistic concurrency:** Add integer `version` column (or `If-Match` / `expectedUpdatedAt`), returning HTTP `409 Conflict` when two teammates modify the same record concurrently (`A-11`).
- **Monetary & reporting accuracy:** Store `value NUMERIC(14,2)` (`A-08`), track `closed_at` independently from `updated_at` (`A-07`), and compute dashboard KPIs and daily UTC/timezone aggregates via indexed SQL queries.
- **Proxy-aware throttling:** Configure an explicit `TRUSTED_PROXY_HOPS` count to extract the real client IP from `X-Forwarded-For` (right-to-left) behind Render/CDN, combined with per-email lockout throttling (`A-01`).
- **Observability & production readiness:** Emit structured JSON request logs (method, path, status, duration ms, request ID, org ID, actor ID — redacting cookies/secrets), integrate error tracking, configure a paid always-on hosting tier, document Neon PITR backup verification, and prune dev dependencies from runtime images.
