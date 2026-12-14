# GlassCRM — Product Requirements Document (PRD)

| Field              | Value                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| **Product**        | GlassCRM                                                                                                               |
| **Owner**          | Viral Ad Media (`viraladmedia/GlassCRM`)                                                                               |
| **Document Stage** | Baseline Audit + Multi-Tenant SaaS Roadmap                                                                             |
| **Product Status** | Private Preview (single administrator workspace)                                                                       |
| **Audited Commit** | `c9560ef` (`main`, committed `2026-11-12`)                                                                             |
| **Last Updated**   | `2026-12-08`                                                                                                           |
| **Related Docs**   | [CRD](CRD.md) · [TRD](TRD.md) · [UI/UX Audit](UI_UX_AUDIT.md) · [Design System](../design.md) · [README](../README.md) |

---

## 1. Executive Summary

GlassCRM is a focused, self-hosted sales CRM built with React 19, TypeScript 5.8, a zero-framework Node.js HTTP backend, **Neon PostgreSQL**, and self-managed **Better Auth**, deployed as a single full-stack web service (with a Render template). It pairs a prerendered, zero-JavaScript-required public marketing site (`/`, `/product`, `/pricing`, `/contact`) with a protected single-workspace CRM application (`/app`).

This PRD documents two things in parallel:

1. **As-Built Baseline (`c9560ef`):** Every shipped feature, validation constraint, database table, API endpoint, security control, CLI runbook, design token rule, test suite, and verified technical audit finding in the current codebase.
2. **Target Multi-Tenant SaaS Scope (Planned):** The backend, product, operational, and commercial capabilities required to evolve GlassCRM from a single-workspace private preview into a publicly accessible multi-tenant SaaS product.

> **Truthfulness constraint:** GlassCRM does not currently include public pricing tiers, subscription billing, self-serve signup, or multi-tenant isolation. No customer logos, testimonials, SLA guarantees, performance claims, or prices are fabricated in this document or in the product UI.

### 1.1 Repository Evolution Summary

| Commit    | Date       | Milestone                                                                                   |
| --------- | ---------- | ------------------------------------------------------------------------------------------- |
| `67ea36c` | 2025-12-10 | Initial React/Vite frontend prototype with static sample data (`constants.ts`, `types.ts`). |
| `63e8566` | 2026-10-06 | Initial repository audit documenting prototype limitations and setup.                       |
| `5b85220` | 2026-10-06 | First persistent authenticated CRM with SQLite storage and audit remediation (PR #1).       |
| `fff169a` | 2026-11-11 | Migration to Neon PostgreSQL, self-managed Better Auth, and Render deployment (PR #2).      |
| `515c32b` | 2026-11-12 | Prerendered static SaaS marketing site, Coral/Manrope design system, Hallmark UI/UX audit.  |
| `c9560ef` | 2026-11-12 | Protected superadmin dashboard, session revocation, Remember me, and password visibility.   |

---

## 2. Problem Statement, Vision & Positioning

### 2.1 Problem Statement

Small businesses and lean agencies often choose between two poor extremes:

- **Ad-hoc spreadsheets and inboxes** that break down as soon as lead volume grows, lack referential integrity between contacts and opportunities, provide weak auditability, and make period win-rate reporting manual.
- **Enterprise CRM suites** that impose complex configuration, heavy UI clutter, expensive seat licensing, and months of setup before a team can track a simple pipeline.

### 2.2 Product Vision

Deliver a calm, fast, high-craft sales CRM centered on one unmistakable workflow: capture and qualify a lead, attach an opportunity, move it cleanly across six transparent stages (`New` → `Qualified` → `Proposal` → `Negotiation` → `Won` / `Lost`), and review honest period reporting — without losing accessibility, data integrity, or self-hosted control.

### 2.3 Positioning & Brand Constraints

Per [design.md](../design.md):

- **Audience:** Small businesses evaluating a focused sales CRM.
- **Signature artifact:** The real six-stage sales pipeline rendered on a warm-paper aesthetic (`Coral` theme tokens, self-hosted OFL `Manrope` variable font).
- **Current public site job:** Communicate real capabilities truthfully, allow prospective buyers to request private-preview access via email draft (`/contact`), and direct existing users to `/app`.
- **Current open brand inputs:** An approved customer-specific positioning statement and approved public pricing remain pending before replacing the preview copy.

---

## 3. Scope Overview & Capability Matrix

| Capability Area                        | Status      | Summary of Current State (`c9560ef`)                                                    |
| -------------------------------------- | ----------- | --------------------------------------------------------------------------------------- |
| Public marketing site (4 routes)       | Implemented | Static prerendered HTML (`/`, `/product`, `/pricing`, `/contact`), works w/o JS.        |
| Legacy hash-bookmark redirects         | Implemented | Redirects `/#/`, `/#/pipeline`, `/#/leads`, `/#/settings`, `/#/billing` → `/app`.       |
| SEO artifacts (`robots.txt`, sitemap)  | Implemented | Generated at build time; `/app` marked `noindex, nofollow`.                             |
| Email/password authentication          | Implemented | Self-managed Better Auth, public signup disabled, 12–1024 char passwords.               |
| Session security & sign-in UX          | Implemented | 8h server cap, Remember me toggle, Show/Hide password, HttpOnly/Strict cookies.         |
| Single-workspace access control        | Implemented | Database checks `crm_administrator` (`id=1`) or `crm_superadmins`.                      |
| Superadmin platform dashboard          | Implemented | Totals, workspace health, 25/page user directory, session revocation, events.           |
| Lead management & CSV export           | Implemented | Full CRUD, search, status filter, 20/page pagination, formula-safe CSV export.          |
| Six-stage sales pipeline               | Implemented | Full CRUD, drag-and-drop & `<select>` stage movement, stage counts & totals.            |
| Reporting dashboard                    | Implemented | 7/30/365-day KPIs, UTC daily won-value chart, stage volume chart + text data.           |
| Workspace settings & theming           | Implemented | Saved workspace name, support email metadata, Light/Dark/System appearance.             |
| Transactional audit log                | Implemented | Atomic writes in `crm_events` (top 50 in workspace header, top 20 superadmin).          |
| Operator CLI tools & SQLite import     | Implemented | `db:migrate`, `db:import-sqlite`, `admin:reset-password`, `admin:provision-superadmin`. |
| Multi-tenant workspaces / orgs         | Planned     | Single shared workspace only; no `workspace_id` or tenant isolation/RLS.                |
| Public signup & invitations            | Planned     | Disabled at Better Auth layer; no self-serve onboarding or invite tokens.               |
| Team RBAC (member, manager, viewer)    | Planned     | Only global `superadmin` and singleton `administrator` roles exist.                     |
| Transactional email & notifications    | Planned     | Support email is metadata only; contact page uses `mailto:`.                            |
| Subscriptions, checkout & plan limits  | Planned     | `/app#/billing` is an informational "Workspace capabilities" screen.                    |
| Rich CRM objects (notes, tasks, files) | Planned     | Leads and deals store flat scalar attributes only.                                      |
| CSV import & external integrations     | Planned     | Export only; no webhooks, REST API keys, or calendar/email sync.                        |
| SSO/SAML, MFA & passkeys               | Planned     | Email/password credentials only.                                                        |

---

## 4. Users & Access Roles

### 4.1 Implemented Roles

| Role / Actor                | Backing Table / Check             | Capabilities                                                                                                                                                                                     |
| --------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Public Visitor**          | Unauthenticated                   | Reads `/`, `/product`, `/pricing`, `/contact`, `robots.txt`, `sitemap.xml`; opens `mailto:` draft.                                                                                               |
| **Authenticated (None)**    | `"user"` row only (`role = null`) | Can sign in to Better Auth, but receives HTTP `403` on `/api/workspace`, `/api/session`, and `/api/superadmin/*`.                                                                                |
| **Workspace Administrator** | `crm_administrator` (`id = 1`)    | Full read/write access to leads, deals, settings, reporting, CSV export, and activity log. Denied `/api/superadmin/*` (`403`).                                                                   |
| **Superadmin**              | `crm_superadmins` (`user_id` PK)  | Inherits full workspace CRM access **plus** `/app#/superadmin` overview, paginated user directory, and cross-account session revocation. First bootstrap admin automatically receives this role. |
| **Infrastructure Operator** | Server shell + DB credentials     | Runs schema migrations, one-time SQLite imports, admin password resets, and explicit superadmin provisioning via CLI.                                                                            |

> **Note:** Email matching alone never promotes an existing Better Auth user to `administrator` or `superadmin`, and schema migrations never auto-grant `crm_superadmins` to existing accounts (`server/bootstrap.ts:29-38`, `server/superadmin.ts:19`).

### 4.2 Target Multi-Tenant SaaS Roles (Planned)

| Planned Role            | Scope     | Intended Capabilities                                                            |
| ----------------------- | --------- | -------------------------------------------------------------------------------- |
| **Platform Superadmin** | Platform  | Global health, tenant directory, abuse/session controls, audit visibility.       |
| **Organization Owner**  | Workspace | Full CRM + billing management, tenant deletion, ownership transfer, role admin.  |
| **Organization Admin**  | Workspace | Full CRM + invite/remove team members, manage workspace settings & integrations. |
| **Sales Member / Rep**  | Workspace | Create/edit/move leads & deals (optionally scoped to assigned records).          |
| **Read-Only Viewer**    | Workspace | View pipeline, leads, and reporting without write/delete or export privileges.   |

---

## 5. Functional Requirements — As-Built Baseline

### 5.1 Public Marketing Site (`FR-MKT`)

| ID          | Requirement                                                                                                                                                                             | Source                                                            |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `FR-MKT-01` | Render four static HTML routes at build time: `/` (Home), `/product` (Product), `/pricing` (Pricing), and `/contact` (Contact).                                                         | `scripts/prerender.tsx`, `marketing/*.tsx`                        |
| `FR-MKT-02` | Public routes must function fully with JavaScript disabled (navigation links, mobile `<details>` menu, native FAQ `<details>` disclosures, images).                                     | `marketing/MarketingSite.tsx`, `tests/browser/marketing.spec.ts`  |
| `FR-MKT-03` | Public routes must make zero `/api/*` requests and must not bundle or execute the CRM application code.                                                                                 | `index.html`, `vite.config.ts`                                    |
| `FR-MKT-04` | Preserve pre-marketing bookmarks by redirecting `/#/`, `/#/pipeline`, `/#/leads`, `/#/settings`, and `/#/billing` (with optional query string) to `/app` with the same hash.            | `scripts/legacy-route.ts`                                         |
| `FR-MKT-05` | Emit per-route `<title>`, `<meta name="description">`, `<link rel="canonical">`, and Open Graph tags using `PUBLIC_SITE_URL` → `RENDER_EXTERNAL_URL` → `https://glasscrm.onrender.com`. | `scripts/prerender.tsx`                                           |
| `FR-MKT-06` | Generate `dist/robots.txt` (disallowing `/app` and `/api/`) and `dist/sitemap.xml` listing the four public routes.                                                                      | `scripts/prerender.tsx`                                           |
| `FR-MKT-07` | Display real app captures labeled as example data, with responsive `<picture>` phone detail crops at `(max-width: 60rem)`.                                                              | `marketing/Home.tsx`, `marketing/Product.tsx`, `public/product/*` |
| `FR-MKT-08` | Pricing page must state that pricing is still taking shape and publish no unapproved prices or checkout controls.                                                                       | `marketing/Pricing.tsx`                                           |
| `FR-MKT-09` | Contact page must open a prefilled `mailto:viraladmediacontent@gmail.com` draft without displaying a fake submission confirmation.                                                      | `marketing/Contact.tsx`                                           |
| `FR-MKT-10` | Provide a local Vite dev middleware previewing prerendered marketing routes and rewriting `/app` and `/app/` to `/app.html`.                                                            | `vite.config.ts:11-45`                                            |

### 5.2 Authentication & Session Management (`FR-AUTH`)

| ID           | Requirement                                                                                                                                                                                                               | Source                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `FR-AUTH-01` | Authenticate users via email and password using self-managed Better Auth under `/api/auth/*` (`/sign-in/email`, `/get-session`, `/sign-out`).                                                                             | `server/auth.ts`, `auth-client.ts`                  |
| `FR-AUTH-02` | Disable public user registration (`disableSignUp: true`), returning HTTP `400` on `/api/auth/sign-up/email`.                                                                                                              | `server/auth.ts:23`                                 |
| `FR-AUTH-03` | Disable self-service email change and account deletion (`changeEmail: false`, `deleteUser: false`).                                                                                                                       | `server/auth.ts:74`                                 |
| `FR-AUTH-04` | Enforce password lengths of 12–1024 characters for bootstrapping, rotation, provisioning, and Better Auth policy.                                                                                                         | `server/auth.ts:24-25`, `server/bootstrap.ts:15-16` |
| `FR-AUTH-05` | Support verifying imported legacy scrypt hashes formatted as `legacy:<32-hex-salt>:<128-hex-hash>` via `timingSafeEqual`; hash all new passwords with Better Auth's default hasher.                                       | `server/auth.ts:26-37`                              |
| `FR-AUTH-06` | Cap all server sessions at 8 hours (`28,800s`) via both `session.expiresIn` and `databaseHooks.session.create.before`, with 1-hour `updateAge`.                                                                           | `server/auth.ts:39-60`                              |
| `FR-AUTH-07` | Disable cookie caching (`cookieCache.enabled: false`) so sign-out, password reset, and superadmin revocation take effect immediately.                                                                                     | `server/auth.ts:59`                                 |
| `FR-AUTH-08` | Sign-in form provides an accessible Show/Hide password toggle (`aria-controls`, `aria-pressed`) and an unchecked-by-default `Remember me` checkbox (`Max-Age=28800` when checked; browser-session cookie when unchecked). | `workspace.tsx:159-196`                             |
| `FR-AUTH-09` | Lowercase and trim sign-in email before submitting; never store passwords in browser storage; reset `showPassword` on sign-in and sign-out.                                                                               | `workspace.tsx:123,138,230`                         |
| `FR-AUTH-10` | On any `401` API response, dispatch `session-expired` to clear in-memory workspace data and return to the sign-in form.                                                                                                   | `workspace.tsx:23-24,60-64`                         |

### 5.3 Reporting Dashboard (`FR-DASH`)

| ID           | Requirement                                                                                                                                                                                             | Source                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `FR-DASH-01` | Render at `/app#/` (also default fallback for unknown hash routes via `<Navigate to="/" replace />`).                                                                                                   | `App.tsx:38,44`                                |
| `FR-DASH-02` | Allow switching reporting period between **Last 7 days**, **Last 30 days** (default), and **Last 365 days**.                                                                                            | `pages/Dashboard.tsx:14,33-40`                 |
| `FR-DASH-03` | Display four KPI cards: **Won deal value** (USD), **Active leads** (`status !== "Unqualified"`), **Open deals** (stage not `won`/`lost`), and **Win rate** (`round(won / (won + lost) * 100)` or `0%`). | `pages/Dashboard.tsx:48-63`, `shared.ts:71-88` |
| `FR-DASH-04` | Render a vertical bar chart (**Won value by day (USD)**) grouped by UTC date (`YYYY-MM-DD`) plus a collapsible `<details>` accessible text list.                                                        | `pages/Dashboard.tsx:65-87`                    |
| `FR-DASH-05` | Render a horizontal bar chart (**Current pipeline volume**) showing current deal counts across all six stages plus an always-visible text list.                                                         | `pages/Dashboard.tsx:88-107`                   |
| `FR-DASH-06` | Explicitly disclose that revenue and win rate rely on closed deals' most recent `updatedAt` in UTC rather than immutable accounting records.                                                            | `pages/Dashboard.tsx:43-47`                    |

### 5.4 Lead Management (`FR-LEAD`)

| ID           | Requirement                                                                                                                                                                                                                                                | Source                                                                           |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `FR-LEAD-01` | Render at `/app#/leads`; support `?new=1` query parameter to open the New Lead dialog automatically and clear the param via `replace: true`.                                                                                                               | `pages/Leads.tsx:18-23`                                                          |
| `FR-LEAD-02` | Create and edit leads inside a native modal `<dialog>` (`Editor`) with fields: `name` (1–200), `company` (1–200), `email` (valid email ≤ 254), `status` (`New`, `Contacted`, `Qualified`, `Unqualified`), and `value` (finite USD `0..1e12`, step `0.01`). | `components/Editor.tsx`, `shared.ts:15-23`                                       |
| `FR-LEAD-03` | Validate inputs strictly with Zod (`.strict()` rejects unknown keys) on both client and server.                                                                                                                                                            | `shared.ts:15-23`, `server/index.ts:185`                                         |
| `FR-LEAD-04` | Delete leads after user confirmation; block deletion (`400`) when linked deals exist via PostgreSQL `ON DELETE RESTRICT` foreign key.                                                                                                                      | `pages/Leads.tsx:120-134`, `server/store.ts:109-132`, `migrations/001-crm.sql:2` |
| `FR-LEAD-05` | Filter leads by status (`All` + 4 statuses) and case-insensitive substring search across `name`, `company`, and `email`; reset to page 1 when filters change.                                                                                              | `pages/Leads.tsx:24-33`                                                          |
| `FR-LEAD-06` | Paginate filtered leads at **20 records per page** with `Previous`/`Next` controls and total match count.                                                                                                                                                  | `pages/Leads.tsx:34-35,100,150-168`                                              |
| `FR-LEAD-07` | Export currently filtered leads to `glasscrm-leads.csv` (UTF-8 with BOM `\uFEFF`, CRLF line endings), escaping double quotes and prefixing formula-leading characters (`=`, `+`, `-`, `@`, `\t`, `\r`) with `'`.                                           | `pages/Leads.tsx:6-9,36-52`                                                      |
| `FR-LEAD-08` | Render the leads table inside a keyboard-focusable horizontal scroll region with sticky Name column (and sticky Actions column above `480px`).                                                                                                             | `pages/Leads.tsx:81-85`, `index.css:172-213`                                     |

### 5.5 Sales Pipeline (`FR-PIPE`)

| ID           | Requirement                                                                                                                                                                                                                      | Source                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `FR-PIPE-01` | Render at `/app#/pipeline` with six fixed columns: `New`, `Qualified`, `Proposal`, `Negotiation`, `Won`, and `Lost`, each showing deal count and exact USD sum.                                                                  | `pages/Pipeline.tsx:57-88`, `shared.ts:2-13`          |
| `FR-PIPE-02` | Create and edit deals inside `Editor` with fields: `title` (1–200), `leadId` (existing lead UUID), `stageId` (one of 6 stages), `probability` (integer `0..100`, default `20`), and `value` (finite USD `0..1e12`, step `0.01`). | `components/Editor.tsx:120-185`, `shared.ts:24-32`    |
| `FR-PIPE-03` | Disable `Add deal` and show helper copy when the workspace contains zero leads.                                                                                                                                                  | `pages/Pipeline.tsx:36-44`                            |
| `FR-PIPE-04` | Support moving deals between stages via both HTML5 drag-and-drop and a per-card accessible `Stage for <title>` `<select>` control (keyboard/touch parity).                                                                       | `pages/Pipeline.tsx:70-81,94-100,111-129`             |
| `FR-PIPE-05` | Moving a deal to `won` automatically sets `probability = 100`; moving to `lost` automatically sets `probability = 0`; other stages preserve current probability.                                                                 | `pages/Pipeline.tsx:21-22`                            |
| `FR-PIPE-06` | Filter deals across all columns using the shared header search string against `deal.title` and linked `lead.name`.                                                                                                               | `pages/Pipeline.tsx:58-64`                            |
| `FR-PIPE-07` | Delete deals after user confirmation; server verifies linked lead existence (`FOR KEY SHARE`) on deal create/update.                                                                                                             | `pages/Pipeline.tsx:138-161`, `server/store.ts:75-84` |

### 5.6 Workspace Settings & Capabilities (`FR-SET`)

| ID          | Requirement                                                                                                                                                              | Source                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| `FR-SET-01` | Render settings at `/app#/settings` allowing edits to `workspaceName` (1–200), `supportEmail` (`""` or valid email ≤ 254), and `appearance` (`light`, `dark`, `system`). | `pages/Settings.tsx`, `shared.ts:33-39` |
| `FR-SET-02` | Apply `dark` class on `<html>` reactively for `dark` mode or `system` when `prefers-color-scheme: dark` matches.                                                         | `workspace.tsx:93-104`                  |
| `FR-SET-03` | Render capabilities page at `/app#/billing` honestly describing single-workspace features and noting absence of subscriptions, email, team memberships, and SSO.         | `pages/Billing.tsx`                     |

### 5.7 Workspace Navigation, Search & Activity (`FR-NAV`)

| ID          | Requirement                                                                                                                                                                                                                                                                          | Source                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| `FR-NAV-01` | Provide fixed desktop sidebar (`w-64`) and slide-over mobile drawer (`< 768px`) with backdrop, `inert` when hidden, `Escape` dismissal, and focus restoration to `#open-navigation`.                                                                                                 | `components/Sidebar.tsx`                                 |
| `FR-NAV-02` | Conditionally display the `Superadmin` nav link only when `profile.role === "superadmin"`.                                                                                                                                                                                           | `components/Sidebar.tsx:63-65`                           |
| `FR-NAV-03` | Header displays saved `workspaceName`, global search input (auto-navigating to `/leads` if typed from outside `/leads` or `/pipeline`), `New lead` shortcut (`/leads?new=1`), and native `<details>` Activity popover showing signed-in email and up to 50 most recent `crm_events`. | `components/Header.tsx`                                  |
| `FR-NAV-04` | Provide a `Sign out` action calling `authClient.signOut()`, clearing in-memory snapshot, profile, search text, and password visibility state.                                                                                                                                        | `components/Sidebar.tsx:85-100`, `workspace.tsx:224-238` |

### 5.8 Superadmin Platform Dashboard (`FR-ADM`)

| ID          | Requirement                                                                                                                                                                                                                                                                                      | Source                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| `FR-ADM-01` | Render at `/app#/superadmin`. Display an explicit access-denied card with link back to `/` when viewed by a non-superadmin; enforce `role === "superadmin"` on every API request (`403` otherwise).                                                                                              | `pages/Superadmin.tsx:42-51`, `server/index.ts:122-127`        |
| `FR-ADM-02` | Fetch a consistent single-query overview (`GET /api/superadmin?page=N`, `1 ≤ N ≤ 1,000,000`) containing: `users`, `superadmins`, `activeSessions` (unexpired), `leads`, `deals`, workspace metadata, DB/auth status, and 20 latest audit events.                                                 | `server/superadmin.ts:70-103`                                  |
| `FR-ADM-03` | Paginate the registered user directory at **25 accounts per page**, clamping out-of-range page requests to `userPages` while showing role label, unexpired session count, and most recent active session `updatedAt`.                                                                            | `server/superadmin.ts:83-89`, `pages/Superadmin.tsx:146-301`   |
| `FR-ADM-04` | Never include password hashes, session tokens, or server secrets in any superadmin response.                                                                                                                                                                                                     | `server/superadmin.ts:74-101`, `tests/superadmin.test.ts:113`  |
| `FR-ADM-05` | Allow revoking sessions for any account (`POST /api/superadmin/sessions/revoke`) with an inline two-step confirmation UI (`Confirm revoke` / `Cancel`). Always preserve the acting session (`id <> currentSessionId`) and write an audit event naming actor ID, revoked count, and target email. | `server/superadmin.ts:104-128`, `pages/Superadmin.tsx:201-265` |
| `FR-ADM-06` | Disable the revoke button when the target has `0` active sessions (or `≤ 1` for the acting superadmin's own account) and support manual `Refresh overview`.                                                                                                                                      | `pages/Superadmin.tsx:62-69,250-264`                           |

### 5.9 Operator CLI Tools & Legacy Migration (`FR-OPS`)

| ID          | Requirement                                                                                                                                                                                                                                                                                                                                                                        | Source                                                         |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `FR-OPS-01` | `npm run db:migrate` idempotently applies Better Auth migrations, `001-crm.sql`, `002-superadmins.sql`, and default `crm_settings` under PostgreSQL advisory lock `62449751`. Also runs automatically on server boot before listening.                                                                                                                                             | `server/migrate.ts`, `server/migrate-cli.ts`                   |
| `FR-OPS-02` | First server boot on an empty `crm_administrator` table creates the bootstrap user (`CRM_ADMIN_EMAIL`/`CRM_ADMIN_PASSWORD`) and grants both `crm_administrator` (`id=1`) and `crm_superadmins` under advisory lock `62449752`. Refuses if email already exists in `"user"`.                                                                                                        | `server/bootstrap.ts`                                          |
| `FR-OPS-03` | `npm run admin:provision-superadmin` creates or updates a user by email (preserving existing `id` and `crm_administrator` membership), sets display name and hashed password, grants `crm_superadmins`, revokes all prior sessions for that user, and logs an audit event under lock `62449753`.                                                                                   | `server/provision-superadmin.ts`, `server/superadmin.ts:20-66` |
| `FR-OPS-04` | `npm run admin:reset-password` updates the `crm_administrator` (`id=1`) credential password, revokes all sessions for that user, and logs an audit event in one transaction.                                                                                                                                                                                                       | `server/reset-password.ts`                                     |
| `FR-OPS-05` | `npm run db:import-sqlite` opens `CRM_SQLITE_PATH` read-only via built-in `node:sqlite`, validates all rows via Zod, prefixes legacy scrypt hashes with `legacy:`, imports everything in one transaction, records a SHA-256 fingerprint in `crm_imports` for idempotent reruns, blocks overwriting populated targets, excludes sessions, and does **not** grant `crm_superadmins`. | `server/import-sqlite.ts`                                      |

---

## 6. System Architecture, Data Model & API Contracts

### 6.1 High-Level Architecture

```mermaid
flowchart LR
  Browser["Browser (Public or Authenticated)"]
  subgraph Build["Build Time (Vite 6 + tsx)"]
    MktSrc["marketing/*.tsx + index.html"] --> Prerender["scripts/prerender.tsx"]
    Prerender --> StaticDist["dist/ (4 HTML routes, sitemap, robots)"]
    AppSrc["app.html + App.tsx + pages/*.tsx"] --> AppDist["dist/app.html + dist/assets/*"]
  end
  subgraph Runtime["Node.js 24 Web Service (server/index.ts)"]
    Static["Static File Server (prod only)"]
    Auth["Better Auth Handler (/api/auth/*)"]
    API["CRM & Superadmin REST API"]
    Pool["pg.Pool (max: 5, TLS required in prod)"]
  end
  DB[("Neon PostgreSQL")]

  Browser -->|"GET /, /product, /pricing, /contact"| Static
  Browser -->|"GET /app (+ hash routes)"| Static
  Browser -->|"/api/auth/*"| Auth
  Browser -->|"/api/workspace, /leads, /deals, /settings, /superadmin"| API
  Static -.-> StaticDist
  Static -.-> AppDist
  Auth --> Pool
  API --> Pool
  Pool --> DB
```

### 6.2 Technology Stack

| Layer            | Technology                                        | Package / Resolved Version (lockfile)                               |
| ---------------- | ------------------------------------------------- | ------------------------------------------------------------------- |
| Runtime          | Node.js 24 (`engines`: `>=22.13.0`) + `tsx`       | `tsx` `4.23.15`                                                     |
| UI Framework     | React + React DOM + React Router (Hash)           | `react` `19.3.0`, `react-router-dom` `7.18.4`                       |
| Build & Styling  | Vite 6, Tailwind CSS 4, custom CSS tokens         | `vite` `6.4.6`, `tailwindcss` `4.3.3`                               |
| Charts & Icons   | Recharts (separate `charts` chunk), Lucide        | `recharts` `3.10.1`, `lucide-react` `0.555.0`                       |
| Typography       | Self-hosted Manrope variable WOFF2 (OFL)          | `public/fonts/manrope-latin-wght-normal.woff2`                      |
| Validation       | Zod (strict schemas shared client/server)         | `zod` `4.6.7`                                                       |
| Authentication   | Better Auth (self-managed Node + PG)              | `better-auth` `1.7.20`                                              |
| Database Driver  | `node-postgres` (`pg`)                            | `pg` `8.23.1`                                                       |
| Database (Prod)  | Neon PostgreSQL (pooled URLs supported)           | PostgreSQL w/ TLS (`verify-full`)                                   |
| Database (Tests) | Embedded PostgreSQL + ephemeral OpenSSL TLS       | `embedded-postgres` `18.6.0-beta.19`                                |
| Testing & QA     | `node:test`, Playwright, ESLint 10, Prettier      | `@playwright/test` `1.63.0`, `eslint` `10.14.0`, `prettier` `3.9.9` |
| Type Checking    | TypeScript (`strict`, `noUncheckedIndexedAccess`) | `typescript` `5.8.3`                                                |

### 6.3 Database Schema

```mermaid
erDiagram
  user {
    text id PK
    text name
    text email UK
    boolean emailVerified
    timestamptz createdAt
    timestamptz updatedAt
  }
  account {
    text id PK
    text accountId
    text providerId
    text userId FK
    text password
    timestamptz createdAt
    timestamptz updatedAt
  }
  session {
    text id PK
    text userId FK
    text token UK
    timestamptz expiresAt
    timestamptz updatedAt
  }
  crm_administrator {
    integer id PK "CHECK (id = 1)"
    text user_id UK,FK "ON DELETE RESTRICT"
  }
  crm_superadmins {
    text user_id PK,FK "ON DELETE RESTRICT"
    timestamptz granted_at
  }
  crm_leads {
    uuid id PK
    jsonb data
    timestamptz created_at
  }
  crm_deals {
    uuid id PK
    uuid lead_id FK "ON DELETE RESTRICT"
    jsonb data
    timestamptz created_at
  }
  crm_settings {
    integer id PK "CHECK (id = 1)"
    jsonb data
  }
  crm_events {
    uuid id PK
    text action
    timestamptz timestamp
  }
  crm_imports {
    text id PK "SHA-256 fingerprint"
    timestamptz imported_at
  }

  user ||--o{ account : has
  user ||--o{ session : holds
  user ||--o| crm_administrator : assigned
  user ||--o| crm_superadmins : granted
  crm_leads ||--o{ crm_deals : links
```

_(Better Auth also generates `verification` and `"rateLimit"` tables via `getMigrations(auth.options)`.)_

**Indexes:**

- `crm_deals_lead_idx` on `crm_deals(lead_id)`
- `crm_events_timestamp_idx` on `crm_events(timestamp DESC)`

**Transaction-Scoped Advisory Locks (Neon pooling safe):**

- `62449751` — Schema migration (`server/migrate.ts`)
- `62449752` — First-boot admin creation & legacy SQLite import (`server/bootstrap.ts`, `server/import-sqlite.ts`)
- `62449753` — Explicit superadmin provisioning (`server/superadmin.ts`)

### 6.4 HTTP API & Route Inventory

All `/api/*` JSON responses include `Cache-Control: no-store`. All non-`GET` `/api/*` requests require an exact `Origin` header match against `CRM_ORIGIN` (`403` otherwise).

| Method   | Path                              | Auth / Role        | Request Payload / Query                 | Success Response           | Key Error Codes                           |
| -------- | --------------------------------- | ------------------ | --------------------------------------- | -------------------------- | ----------------------------------------- |
| `GET`    | `/api/health`                     | Public             | —                                       | `200 { ok: true }`         | —                                         |
| `*`      | `/api/auth/*`                     | Better Auth        | Auth payload (≤ 32 KB `Content-Length`) | Better Auth JSON + cookies | `400`, `401`, `403`, `413`, `429`         |
| `GET`    | `/api/session`                    | Admin / Superadmin | —                                       | `200 SessionProfile`       | `401`, `403`                              |
| `GET`    | `/api/workspace`                  | Admin / Superadmin | —                                       | `200 Snapshot`             | `401`, `403`                              |
| `PUT`    | `/api/settings`                   | Admin / Superadmin | `settingsInput` (JSON ≤ 32 KB)          | `200 Snapshot`             | `400`, `401`, `403`                       |
| `POST`   | `/api/leads`                      | Admin / Superadmin | `leadInput` (JSON ≤ 32 KB)              | `200 Snapshot`             | `400`, `401`, `403`                       |
| `PUT`    | `/api/leads/:id`                  | Admin / Superadmin | `leadInput` (JSON ≤ 32 KB)              | `200 Snapshot`             | `400`, `401`, `403`, `404`                |
| `DELETE` | `/api/leads/:id`                  | Admin / Superadmin | —                                       | `200 Snapshot`             | `400` (linked deals), `401`, `403`, `404` |
| `POST`   | `/api/deals`                      | Admin / Superadmin | `dealInput` (JSON ≤ 32 KB)              | `200 Snapshot`             | `400` (missing lead), `401`, `403`        |
| `PUT`    | `/api/deals/:id`                  | Admin / Superadmin | `dealInput` (JSON ≤ 32 KB)              | `200 Snapshot`             | `400`, `401`, `403`, `404`                |
| `DELETE` | `/api/deals/:id`                  | Admin / Superadmin | —                                       | `200 Snapshot`             | `401`, `403`, `404`                       |
| `GET`    | `/api/superadmin`                 | Superadmin only    | `?page=1..1000000` (default `1`)        | `200 SuperadminOverview`   | `400`, `401`, `403`                       |
| `POST`   | `/api/superadmin/sessions/revoke` | Superadmin only    | `{ userId: string (1..200) }`           | `200 { revoked: number }`  | `400`, `401`, `403`, `404`                |

**Production Static Routes (`NODE_ENV=production`, `GET`/`HEAD` only):**

- `/` → `dist/index.html`
- `/product`, `/product/` → `dist/product/index.html`
- `/pricing`, `/pricing/` → `dist/pricing/index.html`
- `/contact`, `/contact/` → `dist/contact/index.html`
- `/app`, `/app/` → `dist/app.html` (adds `X-Robots-Tag: noindex, nofollow`; also applied to `/app.html`)
- `/assets/*` → `Cache-Control: public, max-age=31536000, immutable`
- All other files inside `dist/` (canonicalized via `target.startsWith(dist + sep)`) → `Cache-Control: no-cache`

---

## 7. Non-Functional Requirements (`NFR`)

| ID            | Category         | Current Specification / Control                                                                                                                                                                                                                          | Target SaaS Requirement                                                                                                      |
| ------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `NFR-SEC-01`  | Security Headers | Every response sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, strict `CSP` (`style-src` includes `'unsafe-inline'` for Recharts), and `HSTS` (`max-age=31536000`) in production.                       | Maintain headers; add nonce/hash CSP if inline styles are removed; evaluate `includeSubDomains`.                             |
| `NFR-SEC-02`  | Cookie Security  | `HttpOnly`, `SameSite=Strict`, `Secure` (production), signed via `BETTER_AUTH_SECRET` (≥ 32 chars).                                                                                                                                                      | Preserve across custom domains; evaluate `SameSite=Lax` only if OAuth/SSO callbacks require it.                              |
| `NFR-SEC-03`  | CSRF Protection  | Exact `Origin` header check on all non-`GET` `/api/*` requests + `SameSite=Strict` cookies.                                                                                                                                                              | Retain origin validation; ensure webhook endpoints use provider HMAC verification instead.                                   |
| `NFR-SEC-04`  | Rate Limiting    | DB-backed Better Auth limiter: `60 req / 60s` global auth, `10 req / 900s` on `/sign-in/email`. Client IP forced from socket address.                                                                                                                    | Trusted proxy IP extraction (e.g., Render/CDN real-IP config) + per-account throttling to avoid shared-bucket lockouts.      |
| `NFR-SEC-05`  | Data in Transit  | Production `DATABASE_URL` requires `sslmode=require` or `verify-full`; `CRM_ORIGIN` requires exact `https://` origin.                                                                                                                                    | Enforce `verify-full` everywhere with automated cert rotation awareness.                                                     |
| `NFR-SEC-06`  | Secrets Hygiene  | `.env` and `.env.*` (except `.env.example`) gitignored; zero `VITE_`-prefixed secrets; CLI tools never print credentials.                                                                                                                                | Secret scanning in CI + managed secret vault rotation procedures.                                                            |
| `NFR-SEC-07`  | Input Safety     | Parameterized SQL queries throughout; strict Zod schemas; 32 KB JSON body limit; CSV formula neutralization; path traversal guard.                                                                                                                       | Apply uniform `413` streaming limit to `/api/auth/*` as well.                                                                |
| `NFR-A11Y-01` | Accessibility    | Skip links, semantic landmarks, native `<dialog>` and `<details>`, `inert` off-screen drawer, `Escape` focus restore, visible `2px`–`3px` `:focus-visible`, `44px`/`48px` tap targets, `prefers-reduced-motion`, tabular numbers, accessible chart text. | WCAG 2.1 AA automated + manual audit across all new SaaS flows (onboarding, billing, team invites).                          |
| `NFR-PERF-01` | Performance      | Zero CRM JS on public routes; lazy-loaded workspace routes; split `charts` bundle; immutable `/assets/*` caching; 24 KB local Manrope WOFF2.                                                                                                             | Server-side pagination/filtering, delta mutation payloads, async file streaming or CDN for static assets.                    |
| `NFR-REL-01`  | Reliability      | Atomic PG transactions for CRUD + audit events; advisory locks on boot/migration; `15s` request/header timeouts; `maxHeadersCount = 64`; graceful `SIGTERM`/`SIGINT` drain (`10s` hard exit); `/api/health` avoids waking Neon.                          | Deep readiness probe option, automated Neon backups/PITR verification, structured logging, error tracking, and defined SLOs. |
| `NFR-COMP-01` | Compatibility    | Targets Node.js 24 (`.node-version`, `render.yaml`, CI) while `package.json` allows `>=22.13.0` (needed for built-in `node:sqlite`).                                                                                                                     | Align `engines.node`, `@types/node`, and runtime image to a single supported LTS policy.                                     |

---

## 8. Full Codebase Audit & Technical Findings

### 8.1 Repository Scope & Line Counts (`c9560ef`, post-cleanup)

Commit `c9560ef` contained **82 tracked files** (**5,721 lines** across `.ts`, `.tsx`, `.css`, `.sql`, `.html`, `.js`). Removing the 3 unused legacy prototype files (`components/ui/Button.tsx`, `components/ui/Card.tsx`, `metadata.json`) leaves **79 core baseline files** (**5,660 code lines**), plus `PRD.md`, `CRD.md`, and `TRD.md` in `docs/`.

| Directory / Area | Files | Lines | Primary Responsibility                                                                          |
| ---------------- | ----- | ----- | ----------------------------------------------------------------------------------------------- |
| `root`           | 16    | 1,211 | Entry HTMLs, `App.tsx`, `workspace.tsx`, `shared.ts`, `index.css`, configs, README, `design.md` |
| `tests/`         | 10    | 1,174 | 5 `node:test` integration suites, 3 Playwright E2E specs, test PG harness                       |
| `marketing/`     | 7     | 1,102 | Static SaaS pages (`Home`, `Product`, `Pricing`, `Contact`, `MarketingSite`) + CSS              |
| `server/`        | 12    | 910   | HTTP server, Better Auth, PG pool, store, superadmin, bootstrap, migrations, CLIs               |
| `pages/`         | 6     | 901   | `Dashboard`, `Pipeline`, `Leads`, `Settings`, `Billing`, `Superadmin`                           |
| `components/`    | 3     | 375   | `Editor`, `Header`, `Sidebar` (legacy `ui/Button.tsx` & `ui/Card.tsx` removed)                  |
| `styles/`        | 3     | 279   | `tokens.css`, `base.css`, `fonts.css`                                                           |
| `scripts/`       | 2     | 63    | `prerender.tsx`, `legacy-route.ts`                                                              |
| `.hallmark/`     | 2     | 48    | Hallmark v2.0.0 audit log and preflight metadata                                                |
| `docs/`          | 4     | —     | `UI_UX_AUDIT.md`, `PRD.md`, `CRD.md`, `TRD.md`                                                  |
| `.github/`       | 1     | 21    | GitHub Actions CI workflow (`ci.yml`)                                                           |
| `migrations/`    | 2     | 12    | `001-crm.sql` and `002-superadmins.sql`                                                         |
| `public/`        | 8     | —     | `favicon.svg`, Manrope WOFF2 + `OFL.txt`, 5 PNG product captures (171 KB total)                 |

_(Plus `package-lock.json`, `.env.example`, `.gitignore`, `.prettierignore`, `.node-version`, `.hallmark/.gitignore`. See [TRD.md](TRD.md) for the complete file-by-file module specification.)_

### 8.2 Verified Strengths

- Clean separation between public static HTML (`index.html`) and authenticated SPA (`app.html`), verified with JS disabled.
- Minimal dependency surface: zero web framework (`node:http`), built-in `node:sqlite` for legacy imports, built-in `node:test` runner.
- Strong auth hygiene: `disableSignUp: true`, disabled cookie cache, server-enforced 8-hour session cap, `HttpOnly`/`SameSite=Strict`/`Secure` cookies, database-backed authorization on every request, explicit non-escalation rules.
- Transactional persistence with row-level locks (`FOR UPDATE`, `FOR KEY SHARE`) and relational `ON DELETE RESTRICT` integrity.
- High-realism automated tests running against ephemeral TLS-enabled PostgreSQL instances (`embedded-postgres`).
- Hallmark v2.0.0 UI/UX audit closed all baseline findings (**0 Floor, 0 Reflex** with one documented waiver for FAQ rows).

### 8.3 Categorized Audit Findings

#### P1 — Reliability, Security & Correctness Edge Cases

| ID     | Finding                                                                                                                                                                                                                                 | Location                                     | Impact / Recommendation                                                                                                                                         |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `A-01` | **Shared proxy rate-limit bucket:** Overwriting `x-glasscrm-client-ip` with `req.socket.remoteAddress` prevents spoofing, but behind Render's proxy all visitors share one 10-attempts/15-min sign-in bucket.                           | `server/index.ts:46`, `server/auth.ts:65,72` | Acceptable for 1 private admin; causes trivial lockout DoS once multi-user/public SaaS launches. Parse trusted rightmost proxy IP + add per-account throttling. |
| `A-02` | **Actor missing in CRM audit events:** `Store.save`, `Store.remove`, and `Store.settings` do not log which user performed the write, even though both `crm_administrator` and multiple `crm_superadmins` can now mutate data.           | `server/store.ts:102-105,117-120,136`        | Pass `actorId` (or structured actor column) into `crm_events` for accountability. Also log lead name / deal title on delete instead of only UUID.               |
| `A-03` | **Inconsistent body-size limit on `/api/auth/*` vs CRM API:** Auth routes only inspect `Content-Length` (bypassable via chunked encoding); CRM `body()` streams bytes but returns HTTP `400` instead of `413` on `"Request too large"`. | `server/index.ts:36-40,112-113,213-218`      | Enforce streaming byte cap before `handleAuth`, and map `"Request too large"` to `413`.                                                                         |
| `A-04` | **Unhandled `URIError` and malformed UUID `500`s:** `decodeURIComponent()` on malformed percent-encoding (e.g., `/%E0%A4%A`) and non-RFC-4122 36-char hex/hyphen strings in `/api/leads/:id` return `500` instead of `400`/`404`.       | `server/index.ts:76,179`                     | Catch `URIError` → `400`; validate `:id` with `z.string().uuid()`.                                                                                              |
| `A-05` | **Non-JSON upstream error crash in client `api()`:** `workspace.tsx` unconditionally runs `await response.json()`; a reverse-proxy HTML `502`/`504` throws a raw `SyntaxError`.                                                         | `workspace.tsx:21`                           | Check `content-type` or guard `response.json()` with a user-friendly fallback error.                                                                            |

#### P2 — Data Modeling, Scalability & Operational Nuances

| ID     | Finding                                                                                                                                                                                                                                                                      | Location                                               | Impact / Recommendation                                                                                                                             |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `A-06` | **Unbounded full-workspace snapshots:** `GET /api/workspace` and every lead/deal/settings write returns all leads and deals unpaginated; filtering and analytics run client-side.                                                                                            | `server/store.ts:34-58`, `server/index.ts:172-194`     | Move to server-side pagination, search, stage summaries, and single-record write responses as data grows.                                           |
| `A-07` | **No `closedAt` timestamp & chart/KPI boundary drift:** Editing a closed deal refreshes `updatedAt`, shifting historical revenue into the current period. `metrics()` uses a rolling `now - days * 86400000` window while the daily bar chart buckets by UTC calendar dates. | `shared.ts:71-78`, `pages/Dashboard.tsx:16-26`         | Store immutable/explicit `closedAt` when entering `won`/`lost`, and align KPI and chart date ranges to UTC day boundaries.                          |
| `A-08` | **Floating-point currency in JSONB:** Lead/deal `value` is stored as JSON number (`0..1e12`) and summed with IEEE 754 JS floats.                                                                                                                                             | `shared.ts:21,28,80`, `migrations/001-crm.sql`         | Migrate monetary columns to `NUMERIC(14,2)` or integer minor units (`value_cents`) before multi-currency or invoicing.                              |
| `A-09` | **Revoked session count includes expired rows; no session/event cleanup:** `revokeSessions()` deletes expired + unexpired rows while UI displays only unexpired `activeSessions`. Neither `session` nor `crm_events` has retention pruning.                                  | `server/superadmin.ts:80,115-118`                      | Filter `AND "expiresAt" > now()` when reporting active revocations (or separate purge job) and add periodic cleanup/archival.                       |
| `A-10` | **Email validation before `.trim()` in `provisionSuperadmin`:** Unlike `bootstrap.ts`, `superadminInput` validates `z.email()` before trimming whitespace, failing on padded env vars.                                                                                       | `server/superadmin.ts:10-13`                           | Use `z.preprocess` or `z.string().trim().toLowerCase().pipe(z.email().max(254))`.                                                                   |
| `A-11` | **No superadmin de-provisioning CLI or concurrent-edit protection:** Removing a superadmin requires manual SQL; `save()` uses last-write-wins without optimistic concurrency (`updatedAt`/`ETag`).                                                                           | `server/superadmin.ts`, `server/store.ts:59-108`       | Add `admin:revoke-superadmin` CLI and optional optimistic concurrency check for multi-user writes.                                                  |
| `A-12` | **`import-sqlite.ts` empty-check scope:** Checks `crm_administrator`, `crm_leads`, and `crm_deals`, omitting `crm_superadmins` and `"user"`. Does not validate `createdAt` in JS prior to PG insert.                                                                         | `server/import-sqlite.ts:50,80,96`                     | Also check `crm_superadmins` / `"user"` and validate `Date.parse(data.createdAt)`.                                                                  |
| `A-13` | **`render.yaml` keeps devDependencies in runtime slug & uses `free` plan:** `npm ci --include=dev && npm run build` installs `embedded-postgres` and `@playwright/test` into the deployed container. Static assets use blocking `readFileSync` per request.                  | `render.yaml:5,7`, `server/index.ts:105`               | Prune dev deps after build (keeping `tsx` which is in `dependencies`) or compile server with `tsc`/esbuild; upgrade plan before production traffic. |
| `A-14` | **Hardcoded contact email & unindexed JSONB fields:** `viraladmediacontent@gmail.com` is hardcoded in `marketing/Contact.tsx`; lead/deal fields cannot leverage relational B-tree indexes while inside JSONB.                                                                | `marketing/Contact.tsx:2,81`, `migrations/001-crm.sql` | Normalize hot relational columns when implementing multi-tenancy; make contact destination configurable via env var.                                |

#### P3 — Dead Code, UX Polish & Documentation / Config Hygiene

| ID     | Finding                                                                                                                                                                                                                                                                                                            | Location                                                                                          | Impact / Recommendation                                                                                                          |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `A-15` | **Unused legacy prototype files (Resolved):** `components/ui/Button.tsx` (hardcoded `bg-gray-900`/`transition-all`), `components/ui/Card.tsx`, and `metadata.json` ("glassy CRM" AI Studio manifest) were unreferenced anywhere.                                                                                   | `components/ui/`, `metadata.json`                                                                 | **Deleted** during this audit cleanup (along with empty `components/ui/` and macOS `._*` sidecars; `._*` added to `.gitignore`). |
| `A-16` | **Unused runtime dependency `@fontsource-variable/manrope`:** Font WOFF2 and `OFL.txt` were copied into `public/fonts/`; the package is never imported in CSS or TS.                                                                                                                                               | `package.json:25`, `styles/fonts.css`                                                             | Remove from `dependencies` (keeping `public/fonts/OFL.txt` attribution) or import directly from the package.                     |
| `A-17` | **Dead guard `path !== "login"`:** Leftover check for the removed custom `/api/login` endpoint.                                                                                                                                                                                                                    | `workspace.tsx:23`                                                                                | Remove dead branch.                                                                                                              |
| `A-18` | **Inconsistent destructive confirmation UX:** `Leads` and `Pipeline` use blocking `window.confirm()`, while `Superadmin` uses accessible inline confirmation.                                                                                                                                                      | `pages/Leads.tsx:122`, `pages/Pipeline.tsx:144`, `pages/Superadmin.tsx:201`                       | Standardize on inline or `<dialog>` confirmation.                                                                                |
| `A-19` | **Minor copy typo & CSS polish:** `marketing/Home.tsx:115` reads `"The pricing explains"` (missing `"page"`). `index.css` duplicates `@layer base` input rules (`49-54` & `214-220`), and sticky lead-table cells keep `var(--color-cotton)` on row hover.                                                         | `marketing/Home.tsx:115`, `index.css:49,175-188,214`                                              | Fix copy; consolidate base CSS rule; inherit row hover background on sticky cells.                                               |
| `A-20` | **O(leads × deals) lookup in Pipeline & minor UX gaps:** `data.leads.find()` runs inside nested render loops; `Settings.tsx` uses uncontrolled `defaultValue`; Recharts tooltips have no dark-mode style; header Activity `<details>` has no Escape/outside-click close; `Dashboard` calls `Date.now()` in render. | `pages/Pipeline.tsx:61,109`, `pages/Settings.tsx`, `pages/Dashboard.tsx`, `components/Header.tsx` | Pre-index leads by `Map`, polish dark-mode tooltips, and add a React Error Boundary.                                             |
| `A-21` | **Node version alignment & stale remote branches:** `.node-version`, CI, and `render.yaml` target Node `24`, while `package.json` allows `>=22.13.0` and `@types/node` is `^22.14.0`. Four remote feature branches on `origin` match `main` identically.                                                           | `package.json:40,56`, `.node-version`, git remotes                                                | Align `@types/node` and `engines.node` once Node 24 is enforced; prune merged remote branches.                                   |
| `A-22` | **Dependency override tracking:** `package.json` pins `overrides.minimatch: "^11.0.1"` (resolved `11.0.8`) to mitigate ESLint toolchain advisories validated by `npm audit --audit-level=moderate`.                                                                                                                | `package.json:58-60`, `.github/workflows/ci.yml:19`                                               | Periodically verify if upstream ESLint updates eliminate the need for this override.                                             |

_(Documentation drift previously present in `README.md` — missing `002-superadmins.sql`, `admin:provision-superadmin`, `Superadmin` workflow, `scripts/prerender.tsx`, and incomplete Architecture/env-var tables — is remediated alongside this PRD.)_

### 8.4 Automated Test Coverage Audit

| Suite                              | Runner      | Verified Coverage                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/store.test.ts`              | `node:test` | PG CRUD, FK protection on lead delete, missing-lead deal rejection, transaction rollback on event trigger failure, `metrics()`, `currency()`, strict Zod rejection.                                                                                                                                                                                                                                              |
| `tests/api.test.ts`                | `node:test` | Unauthenticated `401`, bad password `401`, cookie flags (`HttpOnly`, `SameSite=Strict`), disabled signup `400`, non-admin `403`, cross-origin `403`, CRUD, FK delete `400`, logout revocation, `reset-password.ts` rotation + revocation, login throttling `429` after 10 failures.                                                                                                                              |
| `tests/superadmin.test.ts`         | `node:test` | Unauthenticated `401`, `rememberMe: true` (`Max-Age=28800`) vs `false` (session cookie), ≤ 8h DB session check, `?page=0` `400`, credential/token/secret redaction, CSRF `403`, strict payload `400`, self-revoke preserves acting session, outsider `403` + remote revoke, 25/page pagination (28 users), role revocation persistence across `bootstrap()`, `provisionSuperadmin()` upsert & password rotation. |
| `tests/migration.test.ts`          | `node:test` | Read-only SQLite import preserving legacy scrypt hash, IDs, timestamps, settings; idempotent rerun; legacy login verification; changed-source rejection against populated target.                                                                                                                                                                                                                                |
| `tests/production.test.ts`         | `node:test` | Production static serving (`/`, `/product`, `/pricing`, `/contact`, `/app`), CSP + HSTS, `X-Robots-Tag: noindex, nofollow`, `404` for missing & `/server/index.ts`, `sitemap.xml` MIME, bundled JS asset fetch, `Secure` session cookie.                                                                                                                                                                         |
| `tests/browser/marketing.spec.ts`  | Playwright  | Zero-JS rendering of all 4 routes, zero `/api/*` requests, no horizontal overflow, mobile menu & FAQ `<details>` at `375×812`, `mailto:` check, `/#/pipeline` → `/app#/pipeline` redirect.                                                                                                                                                                                                                       |
| `tests/browser/workflows.spec.ts`  | Playwright  | Sign-in, Recharts render height, lead create, CSV download filename, deal create & stage `<select>` move to `won`, reload persistence, settings + dark mode, dashboard KPI update & 7-day period, mobile drawer at `390×844`, search empty state, edit, FK delete alert, delete deal + lead, sign-out, zero `pageerror`s.                                                                                        |
| `tests/browser/superadmin.spec.ts` | Playwright  | Show/Hide password toggle, unchecked-default Remember me, persistent vs session cookie across two browser contexts, superadmin overview, refresh, inline revoke confirmation preserving acting session & invalidating second context, mobile `375×812` overflow & heading bounds.                                                                                                                                |

**Identified Test Gaps:**

- No unit test for `csvCell()` spreadsheet formula neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`) and quote escaping (`pages/Leads.tsx:6-9`).
- No E2E test verifying the non-superadmin `administrator` UI denial card at `/app#/superadmin`.
- No E2E test exercising HTML5 drag-and-drop between pipeline stages (only `<select>` is exercised).
- No test covering Leads pagination past 20 records, `PUT /api/settings` validation failure, `HEAD` requests on static routes, malformed percent-encoded paths, or chunked `> 32 KB` auth requests.
- `superadmin.test.ts:113` asserts `/password|token|secret/i` does not appear in `SuperadminOverview` JSON — note that audit events from `reset-password.ts` legitimately include the word `"password"` (harmless log text, not a credential).

---

## 9. Target Multi-Tenant SaaS Requirements & Phased Roadmap

**Implementation update.** The current app has workspace membership roles, switching, and row-level security for CRM records. The optional verified signup flow creates a workspace and owner membership, records legal acceptance, and uses one-time email links. Owners and admins can issue and revoke role-specific workspace invitations. Public signup requires configured account email, Terms of Service, and Privacy Policy URLs. The audited baseline below describes the earlier commit. Production email delivery verification and the other launch gates still require their own checks. See the [current setup instructions](../README.md#email-invitations-and-verified-signup).

### 9.1 Planned SaaS Functional Requirements (`FR-SAAS`)

| ID           | Phase   | Requirement                                                                                                                                                                                                                                                                  |
| ------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FR-SAAS-01` | Phase 0 | Resolve remaining P1/P2 audit items: actor attribution in `crm_events`, `413` streaming cap on auth, `URIError`/UUID validation, non-JSON error handling, `csvCell` unit tests, dead `path !== "login"` guard, and unused `@fontsource-variable/manrope` dependency cleanup. |
| `FR-SAAS-02` | Phase 1 | Introduce `organizations` (tenants) and `memberships` (`owner`, `admin`, `member`, `viewer`) tables; scope all CRM tables (`leads`, `deals`, `settings`, `events`) by `organization_id` with composite indexes and PostgreSQL Row-Level Security (RLS) defense-in-depth.     |
| `FR-SAAS-03` | Phase 1 | Require active tenant membership check on every CRM query/mutation; add workspace switcher for users belonging to multiple organizations; add tenant-scoped `closedAt` and relational normalized columns (`NUMERIC(14,2)` money).                                            |
| `FR-SAAS-04` | Phase 1 | Move workspace reads/writes to server-side pagination, search, sorting, period aggregation queries, and delta JSON responses; add optimistic concurrency checks (`version` or `updatedAt`).                                                                                  |
| `FR-SAAS-05` | Phase 1 | Configure trusted reverse-proxy IP extraction and per-account rate limiting so tenants cannot trigger cross-tenant sign-in lockouts.                                                                                                                                         |
| `FR-SAAS-06` | Phase 2 | Integrate a transactional email provider for email verification, self-service password reset, team invitation tokens, and server-handled `/contact` inquiries (with spam protection).                                                                                        |
| `FR-SAAS-07` | Phase 2 | Enable controlled public signup (waitlist/invite-gated or open), onboarding flow creating the user's initial organization, and legal/privacy consent (`Terms`, `Privacy Policy`).                                                                                            |
| `FR-SAAS-08` | Phase 3 | Integrate payment provider (e.g., Stripe) with webhook signature verification, idempotent billing state sync, plan entitlements (seats, leads/deals limits if applicable), customer portal, and replace placeholder `/pricing` and `/app#/billing`.                          |
| `FR-SAAS-09` | Phase 4 | Expand core CRM workflows: record detail drawer, notes/timeline comments, follow-up tasks & due dates, deal owner assignment, custom lead sources/tags, CSV import with duplicate detection, and full searchable/exportable audit log.                                       |
| `FR-SAAS-10` | Phase 5 | Enterprise readiness: MFA/TOTP & passkeys (via Better Auth plugins), SSO/SAML, custom pipeline stages, multi-currency, outbound webhooks/API keys, automated data export/deletion workflows, and expanded Superadmin tenant/support tooling.                                 |

### 9.2 Phased Delivery Roadmap & Launch Gates

```mermaid
flowchart LR
  P0["Phase 0: Hardening & Hygiene"] --> P1["Phase 1: Multi-Tenant Core"]
  P1 --> P2["Phase 2: Email & Onboarding"]
  P2 --> P3["Phase 3: Billing & Plans"]
  P3 --> P4["Phase 4: CRM Depth"]
  P4 --> P5["Phase 5: Enterprise & Scale"]
```

**Mandatory Public Launch Gates (before removing Private Preview notices):**

1. Cross-tenant isolation regression suite proving zero read/write/export/event leakage between Organization A and Organization B.
2. Verified transactional email delivery (SPF/DKIM/DMARC) for verification, invites, and password reset.
3. Approved public pricing published on `/pricing` and matched to enforced server-side entitlements on `/app#/billing`.
4. Published Privacy Policy, Terms of Service, support contact channel, and account/data deletion procedure.
5. Trusted-proxy rate limiting, production error monitoring, structured request logging, and tested Neon backup/restore drill.
6. Paid/always-on hosting tier replacing Render's `free` plan to eliminate cold starts.

---

## 10. Risks, Dependencies & Open Decisions

### 10.1 Key Risks

| Risk                                            | Likelihood      | Severity | Mitigation                                                                                      |
| ----------------------------------------------- | --------------- | -------- | ----------------------------------------------------------------------------------------------- |
| Cross-tenant data leak during SaaS migration    | Medium          | Critical | Enforce `organization_id` in all queries **and** PostgreSQL RLS + automated cross-tenant tests. |
| Shared proxy IP lockout on sign-in              | High (at scale) | High     | Extract trusted proxy client IP and add per-account throttling before multi-user launch.        |
| Reporting inaccuracy from mutable `updatedAt`   | Medium          | Medium   | Disclosed in UI today; replace with explicit `closedAt` before billing/team analytics.          |
| Performance degradation on large workspaces     | Medium          | Medium   | Replace full-snapshot fetches with server-side pagination and aggregate queries.                |
| Premature marketing promises (pricing/features) | Low             | High     | Preserve preview copy discipline until backend launch gates pass.                               |

### 10.2 Open Decisions Required from Stakeholders

1. **Brand positioning:** Approved customer-specific value proposition beyond private-preview copy (`docs/UI_UX_AUDIT.md:34`).
2. **Commercial pricing & packaging:** Free tier vs. trial, seat vs. workspace pricing, record/feature limits, currency support.
3. **Self-hosted vs. cloud positioning:** Whether to keep single-workspace self-hosting officially supported alongside hosted SaaS.
4. **Vendor selection:** Transactional email provider (e.g., Resend, Postmark), payment processor (e.g., Stripe), observability stack.
5. **Hosting tier & data residency:** Production Render tier (or alternate host), Neon region(s), and backup/PITR retention policy.
6. **Legal & compliance baseline:** Terms of Service, Privacy Policy, GDPR export/erasure SLA, and custom support domain replacing `viraladmediacontent@gmail.com`.

---

## 11. Success Metrics Framework

_No production analytics or baseline measurements exist in the repository today. The metrics below define what should be tracked once instrumentation and multi-tenant launch milestones are active._

| Stage             | Metric                              | Definition / Signal                                                                            |
| ----------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| **Acquisition**   | Preview inquiry / signup conversion | Visitors to `/`, `/product`, `/pricing` completing `/contact` or signup.                       |
| **Activation**    | Time to first pipeline movement     | % of new workspaces adding ≥ 1 lead, ≥ 1 deal, and moving 1 stage within 24h.                  |
| **Engagement**    | Weekly active workspaces (WAW)      | Workspaces recording ≥ 1 lead/deal mutation per 7-day window.                                  |
| **Data Quality**  | Reporting hygiene                   | % of closed deals moved through `won`/`lost` with non-zero value.                              |
| **Reliability**   | API error rate & availability       | Non-4xx server error rate (`5xx` < 0.1%) and `/api/health` uptime.                             |
| **Security**      | Auth anomaly & patch latency        | Rate-limited sign-in spikes (`429`), session revocations, zero moderate+ `npm audit` findings. |
| **Accessibility** | Automated + Hallmark audit status   | 0 Floor / 0 Reflex regressions; zero critical WCAG 2.1 AA violations.                          |
