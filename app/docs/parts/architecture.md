## 0.1 Stack

| Part | Choice |
|---|---|
| Database | PostgreSQL 16 (17 on the Mac); plain SQL migrations in `db/migrations`, idempotent seeds in `db/seed` |
| Server | Node.js 22+ running TypeScript directly through `tsx` (no build step), Fastify, the `pg` driver with hand-written SQL |
| Screens | React 19 + Vite, in `web/src` (`screens/` one file per screen, `shell/` top menu, side panel and search, `lib/` shared code, `styles/` the theme) |
| Phone | The same screens at `#/m` (`web/src/screens/mobile.tsx`, `lib/phone.ts`): IndexedDB offline queue, web push with its own VAPID keys |
| Desktop | Electron in `desktop/` with `embedded-postgres`; the server runs inside the app (`server/src/desktop.ts`) |
| Tests | `node --test` through `tsx` against the same database (`npm test`), results saved to `progress/out/tests.json` for the progress page |
| AI | Anthropic API (`ANTHROPIC_API_KEY`, model from `NUMERA_AI_MODEL`); every AI answer is a draft for a person to approve |

## 0.2 One server, many apps

One Fastify server (`server/src/app.ts`, `buildApp()`) serves the API under `/api`, the built screens, the phone app,
the per-app pages `/app/<key>/` with their manifests and icons (`routes/apps.ts`), and the no-login pages (customer
and supplier portals, booking pages, surveys, payment pages) that are reached by a token. `buildApp({ scheduler: true })`
also starts the background jobs (recurring invoices and journals, backups, mail, benchmarks, integrations, eCommerce
sync, appointments reminders, licence renewals and the others listed per module).

## 0.3 Tenants, companies and users

- A **tenant** is one customer account (a business group or a CA practice). It holds one or more **companies**
  (`company`), each with its own books, financial years, branches (`branch`), godowns and settings.
- `create_company()` copies the 28-group Indian chart of accounts, voucher types, numbering series, default ledgers,
  settings, the first financial year and the head office into a new company.
- **Users** (`app_user`) belong to a tenant and reach companies through `user_company`, each with a **role**
  (`role`) and an optional permission profile (Settings › Users and Access, USR-01..05). External users (CA,
  auditor, supplier, customer) get narrower access.
- Every business row carries `company_id`; the API reads the company from the session (`lib/scope.ts`), never from
  the request.

## 0.4 Sign-in and sessions

`server/src/auth.ts`: scrypt password hashes; server-side sessions (`app_session`, only a hash of the token is
stored) in the httpOnly cookie `nm_sid`; lockout after repeated failures and an idle timeout, both from settings
(`sec.*`); login history; sign-in hours, days, validity dates and allowed IP addresses per user from Users and Access. Portals and booking pages use their
own tokens and never see office data.

## 0.5 Guards in the database

- **Balanced vouchers.** A voucher whose debits and credits differ cannot be saved (trigger).
- **Lock date.** Nothing dated on or before the company's lock date can be added, changed or deleted
  (`company_lock_date()`, migration `010_lock_trigger.sql`); Close the Month and Year-End Close set it.
- **Audit log.** `audit_log` is append-only: every change records who, when, what and from which screen; the Audit
  Trail report (Companies Act rule 3(1)) reads it.
- **One number per year.** Voucher and document numbers are unique per series and financial year.

## 0.6 Modules switch on and off

`shared/modules.ts` (`MODULE_DEFS`) names each sellable module, its menu groups, the `/api` prefixes only it uses,
and the modules it needs. When a module is off for a company, its menus, search entries and phone tabs are hidden,
its screens say "not switched on", and its API answers **403** (`routes/console.ts`). Data stays; switching back on
shows everything as it was. Scheduler jobs and no-login pages check `moduleOn()` themselves. The account state from
the Console (blocked, read-only after a trial, plan limits) is applied the same way. Details: `docs/modules.md`.

## 0.7 Shared services

- **Stock moves** go through `lib/stockmove.ts` (`moveStock`), so every module (sales, purchase, POS, van sales,
  rental, production, eCommerce) keeps the same stock and valuation.
- **Invoices** are computed by `routes/invoices.ts` (`computeInvoice`): GST by place of supply, rounding, TCS.
- **Approvals** (`routes/approvals.ts`, `approvalsplus.ts`): rules by amount and kind, approve from the phone.
- **Mail** (`routes/mail.ts`, SMTP per company) and **WhatsApp** (`server/src/wa/`, `waSend` for every module).
- **Alerts, search, dashboard, imports, exports, backups** are platform features (PLT-xx).

## 0.8 Module code layout

Newer modules keep all their code in their own folder with their own table prefix, so they can be sold alone later,
and touch the books only through one `books.ts` file:

| Module | Server folder | Table prefix |
|---|---|---|
| Fleet | `server/src/fleet/` | `fleet_` |
| Helpdesk | `server/src/helpdesk/` | `hd_` |
| Timesheets | `server/src/timesheets/` | `tsx_` |
| Marketing | `server/src/mkt/` | `mkt_` |
| Equipment rental | `server/src/rent/` | `rent_` |
| Subscriptions | `server/src/subs/` | `sub_` |
| Vendor management | `server/src/vms/` | `vms_` |
| eCommerce sync | `server/src/ecom/` | `ecom_` |
| ESG and BRSR | `server/src/esg/` | `esg_` |
| Product lifecycle | `server/src/plm/` | `plm_` |
| Customer portal | `server/src/cportal/` | `cp_` |
| WhatsApp | `server/src/wa/` | `wa_` |
| Government tenders | `server/src/tenders/` | `gt_` |
| Licences | `server/src/lic/` | `lic_` |
| Labour laws | `server/src/labour/` | `lab_` |
| Appointments | `server/src/apt/` | `apt_` |
| Staff planning | `server/src/pln/` | `pln_` |

Older modules (accounting, GST, TDS, sales, purchase, stock, payroll, CRM, dealers and the others) are in
`server/src/routes/<name>.ts`.

## 0.9 Migration number ranges

Parallel build threads each had their own range so migrations never clash: core 001–149, build 150–199, misc
200–249, phone 250–299, sales 300–349, screen numbers 350–399, six features 400–449, vendors 450–499, users and
access 500–549, Marketing 600–649, Fleet 650–699, Rental 700–749, Subscriptions 800–849, Helpdesk and timesheets
850–899, Console 900–949, eCommerce 1000–1049, ESG 1050–1099, PLM 1100–1149, Customer portal 1150–1199,
WhatsApp 1200–1249, Tenders 1250–1299, Licences 1300–1349, Labour 1350–1399, Appointments and staff planning
1400–1449. A migration is never edited once pushed: `Start Numera.command` applies every pushed migration on the Mac.
