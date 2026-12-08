# GlassCRM — Customer Requirements Document (CRD)

| Field              | Value                                                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| **Product**        | GlassCRM                                                                                                               |
| **Owner**          | Viral Ad Media (`viraladmedia/GlassCRM`)                                                                               |
| **Document Type**  | Customer Requirements Document (Personas, Business Needs, JTBD, Acceptance Criteria & Gap Analysis)                    |
| **Product Status** | Private Preview (single administrator workspace)                                                                       |
| **Audited Commit** | `c9560ef` (`main`, committed `2026-11-12`)                                                                             |
| **Last Updated**   | `2026-12-08`                                                                                                           |
| **Related Docs**   | [PRD](PRD.md) · [TRD](TRD.md) · [UI/UX Audit](UI_UX_AUDIT.md) · [Design System](../design.md) · [README](../README.md) |

---

## 1. Executive Summary & Purpose

This Customer Requirements Document captures the needs, business problems, jobs-to-be-done (JTBD), operational constraints, usability expectations, and acceptance criteria of **GlassCRM's customers, end users, and workspace operators**.

It spans two horizons:

1. **Current Private Preview (As-Built Baseline, `c9560ef`):** Needs currently met for a single-business administrator workspace, platform superadmins, self-hosting operators, and prospective buyers evaluating the public site.
2. **Target Multi-Tenant SaaS (Planned):** Needs that small-business and agency customers expect before GlassCRM can be marketed or sold as a self-serve, multi-workspace cloud product.

Every customer requirement (`CR-*`) maps explicitly to implementation status (`Met`, `Partially Met`, or `Gap — Planned`) and traces back to [PRD.md](PRD.md) (`FR-*`, `NFR-*`) and automated verification suites.

> **Disclosure:** No external customer interviews, testimonials, logos, or approved public price points are stored in this repository. Customer needs documented here are grounded directly in GlassCRM's implemented product scope, public messaging (`marketing/`), design brief (`design.md`), and standard multi-tenant B2B CRM buyer requirements explicitly flagged as pending work in the repository.

---

## 2. Customer Segments & Target Personas

### 2.1 Primary Segments

| Segment                               | Team Size   | Fit Today (`c9560ef`)                             | Target SaaS Fit | Primary Buying Driver                                      |
| ------------------------------------- | ----------- | ------------------------------------------------- | --------------- | ---------------------------------------------------------- |
| **Solo Consultants & Micro-Founders** | 1 person    | **High** (self-hosted or dedicated preview)       | High            | Simple contact-to-deal tracking without CRM bloat.         |
| **Small Agencies & Service Shops**    | 2–15 people | **Low** (no team roles or multi-user attribution) | **High**        | Shared six-stage pipeline with clear deal ownership.       |
| **Self-Hosted Small Businesses**      | 1 operator  | **High** (Node + Neon PostgreSQL)                 | Medium–High     | Full data ownership, no forced seat license, CSV export.   |
| **Platform Owner (Viral Ad Media)**   | 1–3 admins  | **High** (Superadmin console + CLIs)              | **High**        | Secure access control, session revocation, honest preview. |

### 2.2 Personas

#### P1 — Prospective Buyer / Evaluator (Public Visitor)

- **Profile:** Small-business owner or operations lead evaluating CRM alternatives from desktop or mobile.
- **Goals:** Understand the actual workflow quickly using real product screenshots, confirm pricing and signup availability without sales friction, and contact the team with minimal effort.
- **Frustrations:** Bait-and-switch "free" pages, fake interactive demos, unlabelled stock mockups, heavy marketing sites that break on slow phones or restricted browsers, or contact forms that silently fail.

#### P2 — Solo Business Owner / Workspace Administrator

- **Profile:** Founder, agency principal, or solo salesperson running day-to-day outreach, quoting, and closing.
- **Goals:** Capture leads in seconds, track qualification status, attach opportunities to real contacts, advance deals across clear stages, spot open pipeline value, and verify won revenue & win rate over a period.
- **Frustrations:** Losing contacts in email threads, accidentally deleting a contact linked to an active proposal, spreadsheets mangling values or formulas, squinting at unreadable mobile tables.

#### P3 — Sales Team Manager _(Target SaaS)_

- **Profile:** Head of sales or agency partner overseeing 2–15 reps.
- **Goals:** Invite team members with appropriate permissions, assign leads/deals to owners, monitor team-wide pipeline and reliable historical revenue (`closedAt`), review who changed what, and manage billing without filing tickets.
- **Frustrations:** Sharing one login across staff, unattributed edits in audit logs, mutable close dates distorting monthly commission/revenue reports.

#### P4 — Sales Representative _(Target SaaS)_

- **Profile:** Account executive or SDR updating records between calls.
- **Goals:** Fast search, quick stage changes on desktop or phone, logging call notes and follow-up tasks directly on a lead or deal, importing event lead lists via CSV.
- **Frustrations:** Too many required fields, slow page reloads, desktop-only drag-and-drop without keyboard/touch alternatives.

#### P5 — Platform Owner / Security Administrator (Superadmin)

- **Profile:** Accountable platform administrator overseeing account registrations, workspace health, and active sessions.
- **Goals:** See accurate account, superadmin, session, and record totals; detect unexpected accounts; immediately sign out lost or compromised devices without locking themselves out; confirm no secrets leak in admin responses.
- **Frustrations:** Cached cookies remaining valid after sign-out or password rotation, manual SQL session invalidation, opaque privilege escalation.

#### P6 — Self-Hosting Technical Operator

- **Profile:** Developer or IT contractor deploying GlassCRM on Render + Neon (or migrating from an older SQLite deployment).
- **Goals:** Predictable single-service deployment with clear environment variables, automatic safe schema migrations, zero-data-loss legacy import, password recovery runbooks, and no silent overwriting of existing data.
- **Frustrations:** Undocumented env vars, destructive re-runs of migration/import scripts, native DB binary build failures, leaked secrets in client bundles.

---

## 3. Business Context & Core Customer Problems

| Problem ID | Customer Pain Point                                                                  | Business Consequence if Unsolved                                            |
| ---------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `CP-01`    | **Disconnected contacts and deals** in spreadsheets or notes.                        | Orphaned proposals, missed follow-ups, accidental deletion of key contacts. |
| `CP-02`    | **Heavy, over-engineered CRM tools** designed for enterprise hierarchies.            | Slow onboarding, abandoned adoption, team drifts back to spreadsheets.      |
| `CP-03`    | **Unreliable or exaggerated reporting** detached from actual pipeline records.       | Poor revenue forecasting and distrust of dashboard figures.                 |
| `CP-04`    | **Unclear product/pricing transparency** during early-access previews.               | Wasted buyer time, broken trust, unexpected fees or lock-in.                |
| `CP-05`    | **Insecure or slow session revocation** when devices are lost or staff rotate.       | Unauthorized access to confidential customer lists and deal values.         |
| `CP-06`    | **Data lock-in and risky spreadsheet exports** (formula injection, broken encoding). | Customers fear adopting an early product or opening exported CSVs in Excel. |
| `CP-07`    | **Single-workspace ceiling** blocking multi-person teams and self-serve signup.      | Prevents converting interested agencies into paying SaaS subscribers.       |

---

## 4. Jobs-to-be-Done (JTBD) & Core User Journeys

### 4.1 Jobs-to-be-Done Statements

| JTBD ID   | Persona | Job Statement                                                                                                                                                                                                 |
| --------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JTBD-01` | P1      | When evaluating a lightweight CRM, I want to see the real pipeline, reporting, and honest preview terms without creating an account, so I can decide whether to request access.                               |
| `JTBD-02` | P2      | When a new prospect reaches out, I want to record their name, company, email, status, and value in seconds, so no inquiry slips through the cracks.                                                           |
| `JTBD-03` | P2      | When a lead becomes a real opportunity, I want to link a deal with value and probability and move it across six stages via mouse, touch, or keyboard, so my next move is always visible.                      |
| `JTBD-04` | P2      | When reviewing sales progress for the week, month, or year, I want honest won-value, open-deal, active-lead, and win-rate numbers derived directly from saved records, so I know where revenue stands.        |
| `JTBD-05` | P2      | When sharing a filtered contact list with another tool, I want a clean, Excel-safe CSV export matching my current search and status filter, so I keep full control of my data.                                |
| `JTBD-06` | P5      | When a device is misplaced or an unauthorized account exists, I want to inspect active sessions and immediately revoke access across other devices while staying signed in, so customer data stays protected. |
| `JTBD-07` | P6      | When upgrading from an older SQLite installation or rotating credentials, I want atomic, repeatable, non-destructive commands, so I can operate GlassCRM safely without downtime surprises.                   |
| `JTBD-08` | P3      | _(Planned)_ When onboarding my sales team, I want each person to have their own workspace-scoped login, role, and self-serve billing plan, so we can collaborate securely without sharing credentials.        |

### 4.2 High-Level Customer Journeys

```mermaid
flowchart TD
  J1["1. Discover & Evaluate\n(/, /product, /pricing)"] --> J2{"Existing user?"}
  J2 -- "No" --> J3["Request Preview Access\n(/contact -> mailto draft)"]
  J2 -- "Yes" --> J4["Sign In (/app)\nShow/Hide password + Remember me"]
  J3 -. "Manual operator onboarding\n(future: self-serve signup)" .-> J4
  J4 --> J5["Review Overview (/app#/)"]
  J5 --> J6["Capture & Qualify Leads\n(/app#/leads + CSV export)"]
  J6 --> J7["Advance Deals Across 6 Stages\n(/app#/pipeline)"]
  J7 --> J5
  J4 --> J8["Configure Workspace & Theme\n(/app#/settings)"]
  J4 -->|"Superadmin only"| J9["Inspect Directory & Revoke Sessions\n(/app#/superadmin)"]
```

---

## 5. Customer Requirements Catalog

**Status Legend:** `Met` (fully satisfied at `c9560ef`) · `Partially Met` (works with documented caveat) · `Gap — Planned` (not yet built; required for SaaS).
**Priority Legend (MoSCoW):** `Must` · `Should` · `Could`.

### 5.1 Discovery & Honest Evaluation (`CR-EVAL`)

| ID           | Customer Requirement                                                                                                | Priority    | Status        | PRD Trace                |
| ------------ | ------------------------------------------------------------------------------------------------------------------- | ----------- | ------------- | ------------------------ |
| `CR-EVAL-01` | Public visitors can browse Home, Product, Pricing, and Contact pages without signing in or sending API calls.       | Must        | Met           | `FR-MKT-01`, `FR-MKT-03` |
| `CR-EVAL-02` | Public pages remain fully readable and navigable on phones and with JavaScript disabled.                            | Must        | Met           | `FR-MKT-02`              |
| `CR-EVAL-03` | Screenshots show the actual product (with readable mobile crops) explicitly labeled as example records.             | Must        | Met           | `FR-MKT-07`              |
| `CR-EVAL-04` | Pricing and signup pages state private-preview limitations transparently without invented prices or fake checkouts. | Must        | Met           | `FR-MKT-08`              |
| `CR-EVAL-05` | Requesting access clearly tells the visitor an email draft is opened rather than showing a fake submission message. | Must        | Met           | `FR-MKT-09`              |
| `CR-EVAL-06` | Visitors with saved pre-marketing bookmarks (e.g., `/#/pipeline`) land on the right workspace screen seamlessly.    | Should      | Met           | `FR-MKT-04`              |
| `CR-EVAL-07` | Public buyers can submit an access/contact request directly on the web without a local email client configured.     | Should      | Gap — Planned | `FR-SAAS-06`             |
| `CR-EVAL-08` | Public pages publish approved Privacy Policy, Terms of Service, and customer-facing support domain email.           | Must _(GA)_ | Gap — Planned | `FR-SAAS-07`             |

### 5.2 Access, Onboarding & Account Security (`CR-ACC`)

| ID          | Customer Requirement                                                                                                         | Priority       | Status                                | PRD Trace                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------- | -------------------------- |
| `CR-ACC-01` | Unauthorized visitors cannot view or modify CRM data; protected screens prompt for sign-in.                                  | Must           | Met                                   | `FR-AUTH-01`, `FR-AUTH-10` |
| `CR-ACC-02` | Passwords enforce strong minimum length (≥ 12 chars) and are never stored in plain text or browser storage.                  | Must           | Met                                   | `FR-AUTH-04`, `FR-AUTH-09` |
| `CR-ACC-03` | Users can toggle password visibility on sign-in to reduce typing errors without losing typed text.                           | Should         | Met                                   | `FR-AUTH-08`               |
| `CR-ACC-04` | Users can choose whether to stay signed in across browser restarts (`Remember me`, unchecked by default), capped at 8 hours. | Should         | Met                                   | `FR-AUTH-06`, `FR-AUTH-08` |
| `CR-ACC-05` | Signing out immediately invalidates the server session so stale cookies cannot replay requests.                              | Must           | Met                                   | `FR-AUTH-07`, `FR-NAV-04`  |
| `CR-ACC-06` | Repeated failed logins are automatically throttled to deter brute-force attacks.                                             | Must           | Partially Met _(shared proxy bucket)_ | `NFR-SEC-04`, `A-01`       |
| `CR-ACC-07` | Users who forget their password can self-serve a verified email password reset (instead of operator CLI).                    | Must _(GA)_    | Gap — Planned                         | `FR-SAAS-06`               |
| `CR-ACC-08` | Security-conscious customers can enable MFA (TOTP/passkeys) and enterprise SSO/SAML.                                         | Should _(GA+)_ | Gap — Planned                         | `FR-SAAS-10`               |

### 5.3 Contact & Lead Management (`CR-LEAD`)

| ID           | Customer Requirement                                                                                                                              | Priority       | Status        | PRD Trace                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------- | -------------------------- |
| `CR-LEAD-01` | Users can create, view, edit, and delete leads with name, company, email, status (`New`, `Contacted`, `Qualified`, `Unqualified`), and USD value. | Must           | Met           | `FR-LEAD-02`, `FR-LEAD-04` |
| `CR-LEAD-02` | Invalid lead fields (blank text, malformed email, negative value) are rejected with clear inline errors.                                          | Must           | Met           | `FR-LEAD-03`               |
| `CR-LEAD-03` | Users can search leads by name, company, or email and filter by qualification status, with pagination (20/page).                                  | Must           | Met           | `FR-LEAD-05`, `FR-LEAD-06` |
| `CR-LEAD-04` | Deleting a lead that has linked deals is prevented with an actionable explanation.                                                                | Must           | Met           | `FR-LEAD-04`               |
| `CR-LEAD-05` | Users can export currently filtered leads as a UTF-8 CSV file safe against spreadsheet formula injection.                                         | Must           | Met           | `FR-LEAD-07`               |
| `CR-LEAD-06` | Users can start adding a new lead from any workspace view in one click (`New lead`).                                                              | Should         | Met           | `FR-NAV-03`, `FR-LEAD-01`  |
| `CR-LEAD-07` | Users can bulk-import existing contact lists from CSV with preview and duplicate handling.                                                        | Should _(GA+)_ | Gap — Planned | `FR-SAAS-09`               |
| `CR-LEAD-08` | Users can store phone numbers, notes, call logs, follow-up tasks, tags, and custom fields per lead.                                               | Should _(GA+)_ | Gap — Planned | `FR-SAAS-09`               |

### 5.4 Deal Tracking & Pipeline Control (`CR-DEAL`)

| ID           | Customer Requirement                                                                                                                                      | Priority      | Status                                    | PRD Trace                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------- | -------------------------- |
| `CR-DEAL-01` | Users can create, edit, and delete deals linked to an existing lead with title, USD value, stage, and integer probability (`0–100%`).                     | Must          | Met                                       | `FR-PIPE-02`, `FR-PIPE-07` |
| `CR-DEAL-02` | Deals are organized across six clear stages (`New`, `Qualified`, `Proposal`, `Negotiation`, `Won`, `Lost`) showing per-stage counts and exact USD totals. | Must          | Met                                       | `FR-PIPE-01`               |
| `CR-DEAL-03` | Users can move deals between stages by drag-and-drop **or** keyboard/touch dropdown (`Stage for <deal>`).                                                 | Must          | Met                                       | `FR-PIPE-04`               |
| `CR-DEAL-04` | Closing a deal as `Won` or `Lost` automatically updates probability to `100%` or `0%`.                                                                    | Should        | Met                                       | `FR-PIPE-05`               |
| `CR-DEAL-05` | Users are prevented from creating deals before at least one lead exists, with clear guidance.                                                             | Should        | Met                                       | `FR-PIPE-03`               |
| `CR-DEAL-06` | Users can search deals by title or linked lead name without leaving the pipeline board.                                                                   | Should        | Met                                       | `FR-PIPE-06`               |
| `CR-DEAL-07` | Destructive deletions use calm, accessible confirmation consistent with the rest of the workspace.                                                        | Could         | Partially Met _(uses native `confirm()`)_ | `A-18`                     |
| `CR-DEAL-08` | Teams can define custom pipeline stages, expected close dates, multi-currency amounts, and weighted forecasts.                                            | Could _(GA+)_ | Gap — Planned                             | `FR-SAAS-10`               |

### 5.5 Sales Visibility & Reporting (`CR-RPT`)

| ID          | Customer Requirement                                                                                          | Priority      | Status                             | PRD Trace                  |
| ----------- | ------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------- | -------------------------- |
| `CR-RPT-01` | Users can review Won deal value, Active leads, Open deals, and Win rate over 7, 30, or 365 days.              | Must          | Met                                | `FR-DASH-02`, `FR-DASH-03` |
| `CR-RPT-02` | Charts show daily won value (USD) and current pipeline volume per stage, paired with accessible text values.  | Must          | Met                                | `FR-DASH-04`, `FR-DASH-05` |
| `CR-RPT-03` | Dashboard clearly states how numbers are calculated (UTC grouping, last-updated timestamp) with no fake data. | Must          | Met                                | `FR-DASH-06`               |
| `CR-RPT-04` | Editing a note or typo on a historically Won/Lost deal does not distort revenue for the current month.        | Should _(GA)_ | Gap — Planned _(uses `updatedAt`)_ | `A-07`, `FR-SAAS-03`       |
| `CR-RPT-05` | Monetary totals remain cent-accurate without floating-point drift at high volumes or multi-currency scale.    | Should _(GA)_ | Partially Met _(JS float sums)_    | `A-08`, `FR-SAAS-03`       |
| `CR-RPT-06` | Users can export reports or view custom date ranges in their local timezone.                                  | Could _(GA+)_ | Gap — Planned                      | `FR-SAAS-09`               |

### 5.6 Workspace Personalization & Data Ownership (`CR-CFG`)

| ID          | Customer Requirement                                                                                         | Priority      | Status                           | PRD Trace                  |
| ----------- | ------------------------------------------------------------------------------------------------------------ | ------------- | -------------------------------- | -------------------------- |
| `CR-CFG-01` | Users can customize and persist workspace name, support email metadata, and Light / Dark / System theme.     | Must          | Met                              | `FR-SET-01`, `FR-SET-02`   |
| `CR-CFG-02` | Users can see a truthful summary of installed workspace capabilities without misleading upgrade nags.        | Should        | Met                              | `FR-SET-03`                |
| `CR-CFG-03` | All data persists reliably across reloads, restarts, and deployments in standard PostgreSQL.                 | Must          | Met                              | `NFR-REL-01`               |
| `CR-CFG-04` | Customers can export a complete workspace backup (leads + deals + activity) and request self-serve deletion. | Should _(GA)_ | Partially Met _(leads CSV only)_ | `FR-LEAD-07`, `FR-SAAS-10` |

### 5.7 Administrative Governance & Auditability (`CR-GOV`)

| ID          | Customer Requirement                                                                                                | Priority       | Status                                                         | PRD Trace                |
| ----------- | ------------------------------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------- | ------------------------ |
| `CR-GOV-01` | Authorized users can view a recent log of workspace changes (creates, updates, deletes, settings updates).          | Must           | Met                                                            | `FR-NAV-03`              |
| `CR-GOV-02` | Every record change clearly attributes _which user_ performed it and names deleted records cleanly.                 | Should         | Partially Met _(CRM events omit actor; deletes log UUID only)_ | `A-02`                   |
| `CR-GOV-03` | Platform superadmins can view real account, superadmin, session, and record totals plus a paginated user directory. | Must           | Met                                                            | `FR-ADM-01`–`03`         |
| `CR-GOV-04` | Superadmins can immediately revoke sessions for any user while keeping their own current session active.            | Must           | Met                                                            | `FR-ADM-05`, `FR-ADM-06` |
| `CR-GOV-05` | Non-superadmin users are blocked on both UI and API from accessing superadmin data or actions.                      | Must           | Met                                                            | `FR-ADM-01`              |
| `CR-GOV-06` | Password hashes, session tokens, and server secrets are never exposed in dashboard screens or API payloads.         | Must           | Met                                                            | `FR-ADM-04`              |
| `CR-GOV-07` | Superadmin can search/filter the audit log beyond the latest 20/50 entries and export audit history.                | Should _(GA+)_ | Gap — Planned                                                  | `FR-SAAS-09`             |

### 5.8 Deployment, Portability & Operations (`CR-OPS`)

| ID          | Customer Requirement                                                                                                                                 | Priority | Status        | PRD Trace                |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------- | ------------------------ |
| `CR-OPS-01` | Operators can deploy frontend and backend together as a single Node web service without a persistent disk.                                           | Must     | Met           | `NFR-REL-01`             |
| `CR-OPS-02` | Existing SQLite GlassCRM installations can migrate into Neon preserving credentials, IDs, and timestamps without data loss or accidental overwrites. | Must     | Met           | `FR-OPS-05`              |
| `CR-OPS-03` | Operators can rotate the administrator password or explicitly provision a superadmin via CLI without exposing secrets in logs or code.               | Must     | Met           | `FR-OPS-03`, `FR-OPS-04` |
| `CR-OPS-04` | Operators can revoke a superadmin role via a documented CLI rather than manual SQL.                                                                  | Should   | Gap — Planned | `A-11`                   |
| `CR-OPS-05` | Health monitoring works cleanly without unnecessarily waking a scale-to-zero Neon database.                                                          | Should   | Met           | `NFR-REL-01`             |

### 5.9 Multi-User Collaboration & Tenancy (`CR-TEAM` — Target SaaS)

| ID           | Customer Requirement                                                                                                              | Priority      | Status        | PRD Trace                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- | ------------- | ------------- | -------------------------- |
| `CR-TEAM-01` | Each customer organization gets an isolated workspace whose data is strictly invisible to all other customers.                    | Must _(GA)_   | Gap — Planned | `FR-SAAS-02`, `FR-SAAS-03` |
| `CR-TEAM-02` | New customers can self-register (or accept an invite), verify email, and land in a ready workspace.                               | Must _(GA)_   | Gap — Planned | `FR-SAAS-06`, `FR-SAAS-07` |
| `CR-TEAM-03` | Organization owners/admins can invite teammates by email, assign roles (`Owner`, `Admin`, `Member`, `Viewer`), and remove access. | Must _(GA)_   | Gap — Planned | `FR-SAAS-02`, `FR-SAAS-06` |
| `CR-TEAM-04` | Simultaneous edits by two teammates do not silently overwrite each other without warning.                                         | Should _(GA)_ | Gap — Planned | `A-11`, `FR-SAAS-04`       |
| `CR-TEAM-05` | Leads and deals remain responsive when a team accumulates thousands of records.                                                   | Must _(GA)_   | Gap — Planned | `A-06`, `FR-SAAS-04`       |

### 5.10 Pricing, Billing & Subscription Lifecycle (`CR-BILL` — Target SaaS)

| ID           | Customer Requirement                                                                                                  | Priority    | Status        | PRD Trace    |
| ------------ | --------------------------------------------------------------------------------------------------------------------- | ----------- | ------------- | ------------ |
| `CR-BILL-01` | Buyers can review clear, approved plan tiers, limits, and billing cadence before entering payment details.            | Must _(GA)_ | Gap — Planned | `FR-SAAS-08` |
| `CR-BILL-02` | Workspace owners can subscribe, upgrade, downgrade, update payment methods, download invoices, and cancel self-serve. | Must _(GA)_ | Gap — Planned | `FR-SAAS-08` |
| `CR-BILL-03` | Plan limits (if any) are enforced fairly on the server with clear warnings and without destroying existing data.      | Must _(GA)_ | Gap — Planned | `FR-SAAS-08` |

---

## 6. Operational, Usability, Accessibility & Compliance Expectations

| Domain                 | Customer Expectation                                                                                                                        | Current State (`c9560ef`)                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Visual Craft**       | Calm, legible interface with clear action hierarchy (prominent primary create action, quieter edits, clear danger cues).                    | **Met** — Warm-paper `Coral` tokens, Manrope font, 0 Floor / 0 Reflex Hallmark findings.                 |
| **Accessibility**      | Keyboard-only navigation, visible focus rings, screen-reader labels, ≥ 44px touch targets, accessible chart tables, reduced motion support. | **Met** for core flows; minor polish pending on dark-mode chart tooltips and `window.confirm()` dialogs. |
| **Mobile Usability**   | No horizontal page overflow at `375px` width; readable lead table & pipeline columns; accessible mobile navigation drawer.                  | **Met** — Tested at `375×812` and `390×844` in Playwright.                                               |
| **Browser Support**    | Modern evergreen Chromium, Firefox, and Safari with native `<dialog>`, `<details>`, CSS `oklch()`, and `inert`.                             | **Partially Verified** — CI tests Chromium only; Firefox/Safari not yet in matrix.                       |
| **Data Privacy**       | Zero third-party ad trackers, no external CDN fonts/scripts leaking visitor IPs, no credentials in client bundles.                          | **Met** — Self-hosted Manrope WOFF2, strict `default-src 'self'` CSP.                                    |
| **Data Portability**   | Open PostgreSQL schema + UTF-8 formula-safe CSV export for leads.                                                                           | **Partially Met** — Deals and audit logs do not yet have UI CSV export.                                  |
| **Availability / SLA** | Predictable uptime without long cold starts and documented RPO/RTO backup recovery guarantees.                                              | **Not Defined** — `render.yaml` uses `plan: free`; no SLA or formal backup drill configured.             |
| **Compliance / Legal** | Privacy Policy, Terms of Service, DPA, GDPR erasure/export workflows, SOC 2 (if targeting regulated teams).                                 | **Not Implemented** — Required before accepting public paying customers.                                 |

---

## 7. Detailed Acceptance Criteria

### 7.1 As-Built Private Preview Criteria (Verified)

1. **Zero-JS Public Evaluation (`CR-EVAL-01`, `CR-EVAL-02`):**
   - **Given** a visitor with JavaScript disabled on desktop (`1280×800`) or phone (`375×812`),
   - **When** they open `/`, `/product`, `/pricing`, and `/contact`, toggle the mobile menu, and expand FAQ disclosures,
   - **Then** every page displays its `<h1>`, causes zero horizontal overflow, sends zero `/api/*` requests, and `/contact` exposes a `mailto:viraladmediacontent@gmail.com` link.

2. **Bookmark Continuity (`CR-EVAL-06`):**
   - **Given** an existing user visiting `/#/pipeline`,
   - **When** the page loads with JavaScript enabled,
   - **Then** the browser redirects to `/app#/pipeline` and prompts for sign-in while preserving the hash destination.

3. **Authenticated Sign-In & Session Bounds (`CR-ACC-01`–`05`):**
   - **Given** a valid administrator account,
   - **When** they toggle `Show password`, submit with `Remember me` checked vs. unchecked,
   - **Then** checked yields an `HttpOnly`, `SameSite=Strict` (and `Secure` in prod) persistent cookie with `Max-Age=28800`, unchecked yields a browser-session cookie, both DB session lifetimes are `≤ 8 hours`, and `Sign out` immediately returns `401` on subsequent `/api/workspace` calls.

4. **Lead-to-Deal Referential Integrity (`CR-LEAD-04`, `CR-DEAL-01`):**
   - **Given** a saved lead linked to one deal,
   - **When** the user tries to delete the lead first,
   - **Then** deletion is rejected (`400`) with `"Delete linked deals before deleting this lead"`; after deleting the deal, deleting the lead succeeds and persists across page reload.

5. **Safe CSV Export (`CR-LEAD-05`):**
   - **Given** filtered leads including values starting with `=`, `+`, `-`, `@`, `\t`, or `\r` and embedded quotes,
   - **When** the user clicks `Export filtered leads`,
   - **Then** the browser downloads `glasscrm-leads.csv` containing UTF-8 BOM, only matching rows, doubled internal quotes, and leading `'` neutralization on formula-like cells.

6. **Superadmin Isolation & Session Revocation (`CR-GOV-03`–`06`):**
   - **Given** a superadmin signed into Device A and Device B (plus a separate non-superadmin account),
   - **When** the superadmin revokes sessions for themselves from Device A (via two-step inline confirmation),
   - **Then** Device A remains signed in, Device B is immediately prompted to sign in on reload, the event is logged in `crm_events`, and the non-superadmin receives `403` on `/api/superadmin`.

7. **Idempotent Legacy Migration (`CR-OPS-02`):**
   - **Given** a read-only legacy SQLite CRM file and an empty target Neon database,
   - **When** `npm run db:import-sqlite` runs once and is then re-run unchanged,
   - **Then** records, IDs, timestamps, settings, and legacy scrypt login all succeed; the second identical run is a no-op; and running against a modified source on the populated target exits non-zero with zero target changes.

### 7.2 Target Multi-Tenant SaaS GA Criteria (Release Gates)

1. **Tenant Isolation (`CR-TEAM-01`):**
   - **Given** authenticated users in Organization A and Organization B,
   - **When** User A requests, updates, deletes, or exports any record UUID belonging to Organization B (or calls direct SQL under tenant context with RLS),
   - **Then** every cross-tenant access fails (`403`/`404`) with zero data leakage in responses, CSVs, metrics, or audit feeds.

2. **Independent Rate Limiting (`CR-ACC-06`):**
   - **Given** User X failing sign-in 10 times from IP 1 behind the production reverse proxy,
   - **When** User Y signs in with valid credentials from IP 2,
   - **Then** User Y is **not** locked out with `429`.

3. **Immutable Close Date Reporting (`CR-RPT-04`):**
   - **Given** a deal marked `Won` 45 days ago,
   - **When** a user edits its title today,
   - **Then** the deal does **not** shift into the Last 7 days or Last 30 days won revenue KPI.

4. **End-to-End Billing & Legal Readiness (`CR-BILL-01`–`03`, `CR-EVAL-08`):**
   - **Given** a new buyer on `/pricing`,
   - **When** they review published pricing, Terms of Service, and Privacy Policy, sign up, verify email, and complete checkout,
   - **Then** their workspace entitlements activate idempotently from signed billing webhooks and downgrading preserves existing records safely.

---

## 8. Preview vs. SaaS Expectation Gap Analysis

| Customer Question                       | Typical SaaS Buyer Expectation          | GlassCRM Today (`c9560ef`)                  | Required Messaging Until GA                          |
| --------------------------------------- | --------------------------------------- | ------------------------------------------- | ---------------------------------------------------- |
| "Can I sign up and try it right now?"   | Instant self-serve signup / free trial. | Disabled (`400`); access by manual request. | State private preview; direct to `/contact`.         |
| "Can my 5 sales reps each get a login?" | Per-user seats, roles, invites.         | One shared administrator workspace.         | Explicitly disclose single-workspace limit.          |
| "How much does it cost?"                | Published tier table & card checkout.   | No pricing, plans, or payment processing.   | Keep "Pricing is still taking shape" copy.           |
| "Will it email me password resets?"     | Automated transactional email.          | Operator runs `admin:reset-password` CLI.   | Do not promise email delivery or notifications.      |
| "Can I track notes, calls, and tasks?"  | Activity timeline & reminders per lead. | Flat lead/deal fields + system audit log.   | Market leads, 6-stage pipeline & overview only.      |
| "Are revenue charts accounting-grade?"  | Immutable close-date ledger.            | Derived from mutable `updatedAt` in UTC.    | Keep disclaimer visible on Dashboard (`FR-DASH-06`). |
| "Can I import my spreadsheet?"          | In-app CSV import wizard.               | CSV export only (leads); legacy SQLite CLI. | Advertise filtered CSV export only.                  |

---

## 9. Traceability Matrix

| Customer Req Group       | PRD Requirements              | Primary Code Modules                                                                                                        | Automated Verification                                                        |
| ------------------------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `CR-EVAL-01..06`         | `FR-MKT-01..10`               | `marketing/*`, `scripts/prerender.tsx`, `scripts/legacy-route.ts`                                                           | `tests/browser/marketing.spec.ts`, `tests/production.test.ts`                 |
| `CR-ACC-01..06`          | `FR-AUTH-01..10`, `NFR-SEC-*` | `server/auth.ts`, `auth-client.ts`, `workspace.tsx`                                                                         | `tests/api.test.ts`, `tests/superadmin.test.ts`, `tests/production.test.ts`   |
| `CR-LEAD-01..06`         | `FR-LEAD-01..08`              | `pages/Leads.tsx`, `components/Editor.tsx`, `server/store.ts`                                                               | `tests/store.test.ts`, `tests/api.test.ts`, `tests/browser/workflows.spec.ts` |
| `CR-DEAL-01..07`         | `FR-PIPE-01..07`              | `pages/Pipeline.tsx`, `components/Editor.tsx`, `server/store.ts`                                                            | `tests/store.test.ts`, `tests/api.test.ts`, `tests/browser/workflows.spec.ts` |
| `CR-RPT-01..03`          | `FR-DASH-01..06`              | `pages/Dashboard.tsx`, `shared.ts`                                                                                          | `tests/store.test.ts`, `tests/browser/workflows.spec.ts`                      |
| `CR-CFG-01..03`          | `FR-SET-01..03`               | `pages/Settings.tsx`, `pages/Billing.tsx`, `workspace.tsx`                                                                  | `tests/store.test.ts`, `tests/browser/workflows.spec.ts`                      |
| `CR-GOV-01..06`          | `FR-ADM-01..06`, `FR-NAV-03`  | `pages/Superadmin.tsx`, `server/superadmin.ts`, `components/Header.tsx`                                                     | `tests/superadmin.test.ts`, `tests/browser/superadmin.spec.ts`                |
| `CR-OPS-01..05`          | `FR-OPS-01..05`, `NFR-REL-01` | `server/migrate.ts`, `server/import-sqlite.ts`, `server/reset-password.ts`, `server/provision-superadmin.ts`, `render.yaml` | `tests/migration.test.ts`, `tests/api.test.ts`, `tests/superadmin.test.ts`    |
| `CR-TEAM-*`, `CR-BILL-*` | `FR-SAAS-01..10`              | Planned _(not yet implemented)_                                                                                             | Planned GA test suites                                                        |

---

## 10. Customer-Facing Assumptions, Constraints & Unresolved Decisions

1. **Currency assumption:** All workspace monetary amounts currently format as USD (`en-US`, max 2 decimals). Multi-currency demand must be confirmed before international SaaS launch.
2. **Support contact channel:** Currently points to `viraladmediacontent@gmail.com`. A branded domain address (e.g., `support@glasscrm.<domain>`) should replace it before paid subscriptions.
3. **Commercial policy (unresolved):** Free tier vs. time-limited trial, refund/cancellation terms, seat pricing, and record caps require business sign-off.
4. **Support & uptime commitments (unresolved):** Target response times, maintenance windows, and uptime SLA must be established alongside a paid hosting tier.
5. **Data residency & retention (unresolved):** Current Render template targets `virginia` (AWS `us-east-1` near Neon). Confirm whether EU/regional residency or configurable audit-log retention is required by target customers.
6. **Self-hosted license/distribution (unresolved):** `package.json` is `"private": true` with no top-level `LICENSE` file (only `public/fonts/OFL.txt` for Manrope). Clarify licensing terms if external customers self-host the repository.
