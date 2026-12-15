# Numera — Technical design

How Numera is built, filed under the same numbered feature tree as the functional specification: the architecture first, then for each module the tables, API routes, screens and tests that prove each feature. The module tables are made from `progress/features.json` and checked against the live database, the registered routes and the last test run.

Last made: 15-Dec-2026, from `main` at 5b4691b (2026-12-15). Database: PostgreSQL 17.11 (Homebrew), 517 tables, 63 functions, 10 triggers, 175 migrations applied. Tests: 27 of 30 pass (run 15/12/2026, 09:34:20).

## Design tree

- [0 Architecture](#t-0)
- [1 Accounting](#t-1): [1.1 Accounting](#t-1-1) · [1.2 GST compliance](#t-1-2) · [1.3 TDS/TCS](#t-1-3) · [1.4 Fixed assets](#t-1-4) · [1.5 Bank feeds and UPI](#t-1-5)
- [2 Compliance](#t-2): [2.1 Licences and renewals](#t-2-1) · [2.2 Labour law compliance](#t-2-2)
- [3 Finance](#t-3): [3.1 Treasury](#t-3-1) · [3.2 Costing and MIS](#t-3-2) · [3.3 Internal audit](#t-3-3) · [3.4 Company secretarial](#t-3-4) · [3.5 Documents](#t-3-5) · [3.6 Capex projects](#t-3-6) · [3.7 TReDS](#t-3-7) · [3.8 Loans and subsidies](#t-3-8)
- [4 Sales](#t-4): [4.1 Sales and billing](#t-4-1) · [4.2 POS](#t-4-2) · [4.3 CRM](#t-4-3) · [4.4 Projects and services](#t-4-4) · [4.5 Exports and imports](#t-4-5) · [4.6 Dealer management](#t-4-6) · [4.7 Service and warranty](#t-4-7) · [4.8 Subscriptions](#t-4-8) · [4.9 Customer portal](#t-4-9) · [4.10 Appointments](#t-4-10)
- [5 Tenders](#t-5): [5.1 Government tenders](#t-5-1)
- [6 Purchase](#t-6): [6.1 Purchase](#t-6-1) · [6.2 Sourcing](#t-6-2)
- [7 Vendors](#t-7): [7.1 Vendor portal](#t-7-1) · [7.2 Vendor management](#t-7-2)
- [8 Helpdesk](#t-8): [8.1 Helpdesk](#t-8-1) · [8.2 Timesheets](#t-8-2)
- [9 Marketing](#t-9): [9.1 Marketing](#t-9-1)
- [10 WhatsApp](#t-10): [10.1 WhatsApp](#t-10-1)
- [11 Rental](#t-11): [11.1 Equipment rental](#t-11-1)
- [12 eCommerce](#t-12): [12.1 eCommerce sync](#t-12-1)
- [13 Inventory](#t-13): [13.1 Inventory and warehouse](#t-13-1) · [13.2 Front desk](#t-13-2) · [13.3 Logistics](#t-13-3) · [13.4 Warehouse operations](#t-13-4)
- [14 Fleet](#t-14): [14.1 Fleet management](#t-14-1)
- [15 ESG](#t-15): [15.1 ESG and BRSR](#t-15-1) · [15.2 Print formats](#t-15-2)
- [16 Production](#t-16): [16.1 Manufacturing](#t-16-1) · [16.2 Plant maintenance](#t-16-2) · [16.3 Shop floor](#t-16-3) · [16.4 Product lifecycle](#t-16-4)
- [17 HRMS](#t-17): [17.1 Payroll and HR](#t-17-1) · [17.2 Staff planning](#t-17-2)
- [18 Across the app](#t-18): [18.1 Platform services](#t-18-1) · [18.2 Editions](#t-18-2) · [18.3 AI and smart features](#t-18-3)
- [19 Apps and links](#t-apps)
- [20 Operations](#t-ops)

<a id="t-0"></a>

# 0 Architecture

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

<a id="t-1"></a>

# 1 Accounting

<a id="t-1-1"></a>

## 1.1 Accounting

Sellable modules: **Accounting Core** (`core`) · **Banking** (`banking`; API `/api/bank/reco`, `/api/bank/statement`, `/api/bank/cheque`, `/api/bank/cheques`, `/api/bank/pdc`, `/api/epay`) · **Budgets and Planning** (`planning`; API `/api/budgets`, `/api/recurring-journals`, `/api/jobs`) · **Sales and Billing** (`sales`; API `/api/recurring`, `/api/price-lists`, `/api/schemes`, `/api/margin`).

Migrations: `001_platform.sql`, `002_reference.sql`, `003_accounting.sql`, `011_bank.sql`, `014_series_per_year.sql`, `016_multi_currency.sql`, `017_reminders.sql`, `061_budget.sql`, `062_recurring_journal.sql`, `063_voucher_template.sql`, `082_epayments.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [ACC-01](#f-acc-01) Indian chart of accounts and groups | `account_group`, `group_template`, `ledger` | `GET /api/groups`, `POST /api/groups`, `GET /api/ledgers`, `POST /api/ledgers` | `web/src/screens/groups.tsx`, `web/src/screens/ledgers.tsx` | `acc.coa`, `acc.ledger` | In progress (75%) |
| [ACC-02](#f-acc-02) All voucher types | `voucher`, `voucher_line`, `voucher_type`, `voucher_type_template` | `POST /api/vouchers`, `GET /api/vouchers`, `PUT /api/vouchers/:id`, `POST /api/vouchers/:id/cancel` | `web/src/screens/voucher.tsx` | `acc.voucher` | In progress (75%) |
| [ACC-03](#f-acc-03) Keyboard-first fast entry | `voucher`, `voucher_line` | `POST /api/vouchers` | `web/src/screens/voucher.tsx` | `acc.voucher` | In progress (75%) |
| [ACC-04](#f-acc-04) Multi-branch and multi-GSTIN | `branch`, `gst_registration` | `GET /api/branches`, `POST /api/branches`, `GET /api/gst-registrations`, `POST /api/gst-registrations` | `web/src/screens/setup.tsx` | `plat.multigstin` | In progress (75%) |
| [ACC-05](#f-acc-05) Cost centres and dimensions | `cost_allocation`, `cost_category`, `cost_centre` | `GET /api/cost-centres`, `POST /api/cost-centres` | `web/src/screens/costcentres.tsx` | `acc.costcentre` | In progress (75%) |
| [ACC-06](#f-acc-06) Bank feeds and auto-reconciliation | `bank_statement_line` | `POST /api/bank/:id/statement`, `POST /api/bank/:id/auto-match` | `web/src/screens/banking.tsx` | `bank.import` | In progress (75%) |
| [ACC-07](#f-acc-07) Receivables and payables ageing | `bill_ref`, `party_reminder` | `GET /api/reports/outstanding`, `GET /api/reminders` | `web/src/screens/ageing.tsx`, `web/src/screens/reminders.tsx` | `acc.ageing`, `acc.reminders` | In progress (75%) |
| [ACC-08](#f-acc-08) Cheque printing and post-dated cheques | `bank_instrument` | `GET /api/bank/pdc`, `GET /api/bank/cheque/:lineId` | `web/src/screens/banking.tsx` | `bank.pdc`, `bank.cheque` | In progress (75%) |
| [ACC-09](#f-acc-09) Interest on overdue amounts | `bill_ref`, `ledger` | `GET /api/interest`, `POST /api/interest/post` | `web/src/screens/interest.tsx`, `web/src/screens/ledgers.tsx` | `interest` | In progress (75%) |
| [ACC-10](#f-acc-10) Budgets | `budget`, `budget_line` | `GET /api/budgets`, `PUT /api/budgets/:id/lines`, `POST /api/budgets/:id/fill`, `GET /api/budgets/:id/variance` | `web/src/screens/budgets.tsx` | `budgets` | In progress (75%) |
| [ACC-11](#f-acc-11) Multi-currency | `currency_rate` | `PUT /api/fx/rates`, `GET /api/fx/position`, `POST /api/fx/revalue` | `web/src/screens/currency.tsx` | `fx.rates`, `fx.voucher`, `fx.revalue` (3 pass) | Built |
| [ACC-12](#f-acc-12) Recurring journals and deferred revenue/expense | `recurring_journal`, `recurring_journal_run` | `GET /api/recurring-journals`, `POST /api/recurring-journals`, `POST /api/recurring-journals/run` | `web/src/screens/recurjournals.tsx` | `recurjournal` | In progress (75%) |
| [ACC-13](#f-acc-13) Year-end closing and lock dates | `company_setting`, `fiscal_year` | `PUT /api/period/lock`, `PUT /api/period/closing-stock`, `POST /api/period/year-end/:id/close` | `web/src/screens/period.tsx` | `acc.lock`, `acc.yearend` | In progress (75%) |
| [ACC-14](#f-acc-14) Schedule III financial statements | `account_group`, `ledger`, `voucher`, `voucher_line` | `GET /api/reports/profit-loss`, `GET /api/reports/balance-sheet` | `web/src/screens/statements.tsx` | `rep.pl`, `rep.bs`, `acc.comparatives` | In progress (75%) |
| [ACC-15](#f-acc-15) Bill-wise details and pending bills | `bill_ref` | `GET /api/ledgers/:id/pending-bills` | `web/src/screens/voucher.tsx` | `acc.bills` | In progress (75%) |
| [ACC-16](#f-acc-16) Optional, memo, reversing and post-dated vouchers | `voucher` | `POST /api/vouchers/:id/regular`, `POST /api/vouchers/:id/post` | `web/src/screens/voucher.tsx` | `acc.optional` | In progress (75%) |
| [ACC-17](#f-acc-17) Voucher templates (voucher classes) | `voucher_template` | `GET /api/voucher-templates`, `POST /api/voucher-templates`, `POST /api/voucher-templates/:id/apply`, `DELETE /api/voucher-templates/:id` | `web/src/screens/voucher.tsx` | `vtemplates` | In progress (75%) |
| [ACC-18](#f-acc-18) Separate voucher number series | `number_counter`, `number_series` | `GET /api/voucher-types`, `GET /api/number-series`, `PUT /api/number-series/:id` | `web/src/screens/setup.tsx` | `acc.series` | In progress (75%) |
| [ACC-19](#f-acc-19) Cost categories and job costing | `cost_allocation`, `cost_category`, `cost_centre` | `GET /api/cost-categories`, `POST /api/cost-categories`, `PUT /api/cost-centres/:id`, `POST /api/jobs/:id/status`, `GET /api/cost-report`, `GET /api/cost-centres/:id/entries`, `GET /api/jobs` | `web/src/screens/costcentres.tsx`, `web/src/screens/costreport.tsx`, `web/src/screens/jobcosting.tsx` | `jobcosting` | In progress (75%) |
| [ACC-20](#f-acc-20) Bank reconciliation statement and cheque register | `bank_instrument`, `bank_statement_line` | `GET /api/bank/:id/reco`, `PUT /api/bank/reco`, `GET /api/bank/cheques` | `web/src/screens/banking.tsx` | `bank.reco`, `bank.cheques` | In progress (75%) |
| [ACC-21](#f-acc-21) e-Payments from books | `epay_batch`, `epay_item` | `GET /api/epay/pending`, `POST /api/epay/batches`, `GET /api/epay/batches/:id/file`, `POST /api/epay/items/:id/status`, `POST /api/epay/follow` | `web/src/screens/epay.tsx` | `epay` | In progress (75%) |
| [ACC-22](#f-acc-22) Ratio analysis, cash flow and funds flow | `account_group`, `ledger`, `voucher`, `voucher_line` | `GET /api/reports/cash-flow`, `GET /api/reports/ratios`, `GET /api/reports/funds-flow` | `web/src/screens/statements.tsx` | `rep.cashflow`, `rep.ratios`, `acc.fundsflow` | In progress (75%) |
| [ACC-23](#f-acc-23) Scenario and what-if reports | `voucher` | `GET /api/reports/trial-balance`, `GET /api/reports/profit-loss`, `GET /api/reports/balance-sheet` | `web/src/screens/statements.tsx` | `whatif.pl`, `whatif.tb_bs` | In progress (75%) |
| [ACC-24](#f-acc-24) Exception reports and data verification | `account_group`, `ledger`, `voucher`, `voucher_line` | `GET /api/reports/exceptions` | `web/src/screens/exceptions.tsx` | `acc.exceptions` | In progress (75%) |
| [ACC-25](#f-acc-25) Books and trial balance | `account_group`, `ledger`, `voucher`, `voucher_line` | `GET /api/reports/daybook`, `GET /api/reports/ledger/:id`, `GET /api/reports/trial-balance` | `web/src/screens/daybook.tsx`, `web/src/screens/ledgerreport.tsx`, `web/src/screens/trialbalance.tsx` | `rep.daybook`, `rep.ledger`, `rep.tb` | In progress (75%) |
| [FLW-06](#f-flw-06) Settle oldest bills first | — | `POST /api/vouchers` | `web/src/screens/voucher.tsx` | `flw06` | In progress (55%) |

<a id="t-1-2"></a>

## 1.2 GST compliance

Sellable modules: **Accounting Core** (`core`) · **GST Returns and e-Invoice** (`gst`; API `/api/gst/gstr1`, `/api/gst/gstr3b`, `/api/gst/gstr2b`, `/api/gst/gstr9`, `/api/gst/ims`, `/api/gst/itc-register`, `/api/gst/checks`, `/api/gst/cmp08`, `/api/gst/qrmp`, `/api/gst/audit`, `/api/einvoice`, `/api/ewaybill`, `/api/itc04`) · **Tax Compliance** (`compliance`; API `/api/msme`, `/api/compliance`, `/api/radar`, `/api/gst/notices`, `/api/gst/notice-ai`) · **Sales and Billing** (`sales`; API `/api/recurring`, `/api/price-lists`, `/api/schemes`, `/api/margin`) · **Inventory** (`inventory`; API `/api/kits`, `/api/reorder`, `/api/season-events`, `/api/inventory`, `/api/stock/ageing`, `/api/stock/count-sheet`, `/api/stock/counts`, `/api/stock/expiry`, `/api/stock/movement`, `/api/stock/reorder`, `/api/stock/transfers`, `/api/stock/journals`).

Migrations: `001_platform.sql`, `003_accounting.sql`, `004_items.sql`, `019_stock.sql`, `039_gst_setoff.sql`, `040_gstr2b.sql`, `044_qrmp.sql`, `045_ims.sql`, `046_einvoice.sql`, `048_ewaybill.sql`, `049_gst_notice.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [GST-01](#f-gst-01) GSTR-1 and GSTR-1A | `setting_default`, `voucher`, `voucher_item` | `GET /api/gst/gstr1` | `web/src/screens/gstr1.tsx` | `gst.gstr1` | In progress (75%) |
| [GST-02](#f-gst-02) GSTR-3B | `gst_setoff`, `voucher` | `GET /api/gst/gstr3b`, `POST /api/gst/gstr3b/setoff` | `web/src/screens/gstr3b.tsx` | `gst.gstr3b`, `gst.setoff` | In progress (75%) |
| [GST-03](#f-gst-03) IMS actions | `gstr2b`, `ims_action` | `GET /api/gst/ims`, `POST /api/gst/ims`, `GET /api/gst/checks` | `web/src/screens/ims.tsx` | `gst.ims` | In progress (75%) |
| [GST-04](#f-gst-04) GSTR-2B reconciliation | `gstr2b` | `GET /api/gst/gstr2b`, `POST /api/gst/gstr2b` | `web/src/screens/gstr2b.tsx` | `gst.gstr2b` | In progress (75%) |
| [GST-05](#f-gst-05) ITC tracking and blocked credit | `item`, `voucher_item` | `GET /api/gst/itc-register`, `GET /api/gst/gstr3b`, `POST /api/invoices` | `web/src/screens/gstr3b.tsx`, `web/src/screens/itc.tsx`, `web/src/screens/items.tsx` | `gst.itc` | In progress (75%) |
| [GST-06](#f-gst-06) Reverse charge | `item`, `voucher_item` | `POST /api/invoices`, `GET /api/gst/gstr3b`, `POST /api/gst/gstr3b/setoff` | `web/src/screens/gstr3b.tsx`, `web/src/screens/items.tsx` | `gst.rcm` | In progress (75%) |
| [GST-07](#f-gst-07) Composition scheme | `gst_registration`, `gst_setoff`, `setting_default` | `GET /api/gst/cmp08`, `POST /api/gst/cmp08/post`, `POST /api/invoices` | `web/src/screens/cmp08.tsx`, `web/src/screens/invoice.tsx` | `gst.composition` | In progress (75%) |
| [GST-08](#f-gst-08) GSTR-9 annual return data | `gst_setoff`, `gstr2b`, `voucher`, `voucher_item` | `GET /api/gst/gstr9` | `web/src/screens/gstr9.tsx` | `gst.gstr9` | In progress (75%) |
| [GST-09](#f-gst-09) GSTIN validation and status check | `gst_registration`, `ledger` | `POST /api/ledgers`, `POST /api/gst-registrations`, `GET /api/gst/checks` | `web/src/screens/gstchecks.tsx`, `web/src/screens/ledgers.tsx` | `gst.gstin` | In progress (75%) |
| [GST-10](#f-gst-10) GST notice tracking | `gst_notice`, `gst_notice_step` | `GET /api/gst/notices`, `POST /api/gst/notices`, `PUT /api/gst/notices/:id`, `POST /api/gst/notices/:id/steps`, `GET /api/gst/checks` | `web/src/screens/notices.tsx` | `gst.notices` | In progress (75%) |
| [GST-11](#f-gst-11) QRMP and IFF support | `gst_pmt06`, `gst_registration`, `gst_setoff` | `GET /api/gst/qrmp`, `POST /api/gst/qrmp/pmt06`, `POST /api/gst/gstr3b/setoff` | `web/src/screens/qrmp.tsx` | `gst.qrmp` | In progress (75%) |
| [GST-12](#f-gst-12) Return JSON and Excel export | `voucher` | `GET /api/gst/gstr1/json`, `GET /api/gst/gstr1/xlsx`, `GET /api/gst/gstr3b/json` | `web/src/screens/gstr1.tsx`, `web/src/screens/gstr3b.tsx` | `gst.export` | In progress (75%) |
| [GST-13](#f-gst-13) GST data-quality check | `gst_setoff`, `item`, `ledger`, `voucher`, `voucher_item` | `GET /api/gst/checks` | `web/src/screens/gstchecks.tsx` | `gst.checks` | In progress (75%) |
| [GST-14](#f-gst-14) IRN and signed QR through GSP | — | — | — | — | Not started |
| [GST-15](#f-gst-15) Bulk e-invoice | `einvoice` | `POST /api/einvoice/bulk` | `web/src/screens/einvoice.tsx` | `gst.einvoice` | In progress (75%) |
| [GST-16](#f-gst-16) e-invoice cancellation | `einvoice` | `POST /api/einvoice/:id/cancel` | `web/src/screens/einvoice.tsx` | `gst.einvoice` | In progress (75%) |
| [GST-17](#f-gst-17) e-way bill Part A and B | `ewaybill`, `setting_default` | `GET /api/ewaybill`, `POST /api/ewaybill/check`, `POST /api/ewaybill`, `POST /api/ewaybill/:id/cancel` | `web/src/screens/ewaybill.tsx` | `gst.ewaybill` | In progress (75%) |
| [GST-18](#f-gst-18) Vehicle update and validity extension | `ewaybill` | `POST /api/ewaybill/:id/vehicle`, `POST /api/ewaybill/:id/extend` | `web/src/screens/ewaybill.tsx` | `gst.ewaybill` | In progress (75%) |
| [GST-19](#f-gst-19) 30-day IRP reporting alert | `einvoice`, `setting_default` | `GET /api/einvoice` | `web/src/screens/einvoice.tsx` | `gst.einvoice` | In progress (75%) |
| [GST-20](#f-gst-20) e-invoice practice mode | `company`, `einvoice`, `ledger` | `GET /api/einvoice`, `GET /api/einvoice/:id`, `POST /api/einvoice/:id/generate`, `POST /api/einvoice/:id/cancel`, `PUT /api/company/profile` | `web/src/screens/einvoice.tsx`, `web/src/screens/invoice.tsx`, `web/src/screens/setup.tsx` | `gst.einvoice` | In progress (75%) |

<a id="t-1-3"></a>

## 1.3 TDS/TCS

Sellable modules: **Accounting Core** (`core`) · **TDS and TCS** (`tds`; API `/api/tds/register`, `/api/tds/deposits`, `/api/tds/challans`, `/api/tds/statement`, `/api/tds/certificates`, `/api/tds/certs`, `/api/tds/limits`) · **Sales and Billing** (`sales`; API `/api/recurring`, `/api/price-lists`, `/api/schemes`, `/api/margin`).

Migrations: `003_accounting.sql`, `050_tds.sql`, `052_tds_challan.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [TDS-01](#f-tds-01) TDS on bills and payments (Income Tax Act 2025) | `ledger`, `tds_entry` | `POST /api/invoices`, `GET /api/tds/natures`, `GET /api/tds/register` | `web/src/screens/invoice.tsx`, `web/src/screens/ledgers.tsx`, `web/src/screens/tds.tsx` | `tds.contract`, `tds.nopan` | In progress (75%) |
| [TDS-02](#f-tds-02) TCS | `ledger`, `tds_entry` | `POST /api/invoices`, `GET /api/tds/register` | `web/src/screens/invoice.tsx`, `web/src/screens/tds.tsx` | `tds.tcs` | In progress (75%) |
| [TDS-03](#f-tds-03) Form 140 and 131 data, FVU file | `tds_challan`, `tds_entry` | `GET /api/tds/deposits`, `POST /api/tds/challans`, `GET /api/tds/statement`, `GET /api/tds/certificates` | `web/src/screens/tds.tsx` | `tds.challan`, `tds.deposit` | In progress (75%) |
| [TDS-04](#f-tds-04) Lower-deduction certificates | `tds_cert`, `tds_entry` | `GET /api/tds/certs`, `POST /api/tds/certs`, `DELETE /api/tds/certs/:id` | `web/src/screens/tds.tsx` | `tds.cert` | In progress (75%) |
| [TDS-05](#f-tds-05) Per-party threshold tracking | `tds_entry` | `GET /api/tds/limits` | `web/src/screens/tds.tsx` | `tds.contract`, `tds.goods` | In progress (75%) |
| [TDS-06](#f-tds-06) PAN checks and higher rate without PAN | `ledger`, `tds_entry` | `POST /api/ledgers`, `POST /api/invoices` | `web/src/screens/ledgers.tsx`, `web/src/screens/tds.tsx` | `tds.nopan` | In progress (75%) |

<a id="t-1-4"></a>

## 1.4 Fixed assets

Sellable module: **Fixed Assets** (`assets`; API `/api/assets/depreciation`, `/api/assets/itblock`, `/api/assets/schedule`).

Migrations: `094_fixed_assets.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [FA-01](#f-fa-01) Asset register | `asset`, `asset_class`, `asset_move` | `GET /api/assets/classes`, `POST /api/assets/classes`, `GET /api/assets`, `GET /api/assets/:id`, `POST /api/assets`, `PUT /api/assets/:id`, `POST /api/assets/:id/move`, `POST /api/assets/:id/dispose` | `web/src/screens/assets.tsx` | `fa.register`, `fa.dispose` | In progress (75%) |
| [FA-02](#f-fa-02) Depreciation (Companies Act and Income Tax) | `depreciation_run`, `it_block_opening` | `GET /api/assets/depreciation`, `POST /api/assets/depreciation`, `POST /api/assets/depreciation/:id/cancel`, `GET /api/assets/schedule`, `GET /api/assets/itblock`, `PUT /api/assets/itblock/opening` | `web/src/screens/assets.tsx` | `fa.depfor`, `fa.dispose` | In progress (75%) |

<a id="t-1-5"></a>

## 1.5 Bank feeds and UPI

Sellable module: **Bank Feeds and UPI** (`bankfeeds`; API `/api/bfu`; needs banking).

Migrations: `1450_bank_feeds_upi.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [BFU-01](#f-bfu-01) Bank connections and statement imports | `bfu_connection`, `bfu_sync` | `GET /api/bfu/meta`, `GET /api/bfu/connections`, `POST /api/bfu/connections`, `PUT /api/bfu/connections/:id`, `POST /api/bfu/connections/:id/status`, `DELETE /api/bfu/connections/:id`, `POST /api/bfu/connections/:id/preview`, `POST /api/bfu/connections/:id/import`, `POST /api/bfu/connections/:id/push`, `GET /api/bfu/syncs` | `web/src/screens/bankfeeds.tsx` | `bfu01` | In progress (75%) |
| [BFU-02](#f-bfu-02) Account Aggregator consents and data | `bfu_consent` | `GET /api/bfu/consents`, `POST /api/bfu/consents`, `POST /api/bfu/consents/:id/status` | `web/src/screens/bankfeeds.tsx` | `bfu02` | In progress (75%) |
| [BFU-03](#f-bfu-03) Narrations and bank rules | `bfu_rule`, `bfu_line` | `GET /api/bfu/rules`, `POST /api/bfu/rules`, `PUT /api/bfu/rules/:id`, `DELETE /api/bfu/rules/:id`, `POST /api/bfu/rules/test`, `GET /api/bfu/rules/from-line/:sid` | `web/src/screens/bankfeeds.tsx` | `bfu03` | In progress (75%) |
| [BFU-04](#f-bfu-04) UPI IDs, collections, link and QR | `bfu_vpa` | `GET /api/bfu/vpas`, `POST /api/bfu/vpas`, `DELETE /api/bfu/vpas/:id`, `GET /api/bfu/upi/link`, `GET /api/bfu/upi/collections` | `web/src/screens/bankfeeds.tsx` | `bfu04` | In progress (75%) |
| [BFU-05](#f-bfu-05) Payment gateway settlements | `bfu_settlement`, `bfu_settlement_line`, `bfu_setting` | `GET /api/bfu/settlements`, `GET /api/bfu/settlements/:id`, `POST /api/bfu/settlements/import`, `POST /api/bfu/settlements/:id/receipts`, `POST /api/bfu/settlements/:id/post`, `DELETE /api/bfu/settlements/:id`, `GET /api/bfu/settlements-summary`, `PUT /api/bfu/settings` | `web/src/screens/bankfeeds.tsx` | `bfu05` | In progress (75%) |
| [BFU-06](#f-bfu-06) Feed lines and posting | `bfu_line` | `GET /api/bfu/lines`, `POST /api/bfu/lines/:sid/post`, `POST /api/bfu/lines/run` | `web/src/screens/bankfeeds.tsx` | `bfu01`, `bfu03`, `bfu04` | In progress (75%) |
| [BFU-07](#f-bfu-07) Balance checks and alerts | — | `GET /api/bfu/alerts` | `web/src/screens/bankfeeds.tsx` | `bfu07` | In progress (55%) |
| [BFU-08](#f-bfu-08) Bank feeds dashboard and module | — | `GET /api/bfu/dashboard` | `web/src/screens/bankfeeds.tsx` | `bfu07` | In progress (55%) |

<a id="t-2"></a>

# 2 Compliance

<a id="t-2-1"></a>

## 2.1 Licences and renewals

Sellable module: **Licences and Renewals** (`licences`; API `/api/lic`).

Migrations: `1300_licences.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [LIC-01](#f-lic-01) Licence register and ready Indian licence kinds | `lic_type`, `lic_licence` | `GET /api/lic/types`, `POST /api/lic/types`, `DELETE /api/lic/types/:code`, `GET /api/lic/licences`, `GET /api/lic/licences/:id`, `POST /api/lic/licences`, `PUT /api/lic/licences/:id`, `POST /api/lic/licences/:id/close`, `DELETE /api/lic/licences/:id`, `POST /api/lic/licences/import` | `web/src/screens/licences.tsx` | `lic01` | In progress (75%) |
| [LIC-02](#f-lic-02) Expiry status, reminders, escalation, calendar and alerts | `lic_setting`, `lic_reminder` | `GET /api/lic/settings`, `PUT /api/lic/settings`, `POST /api/lic/reminders/run`, `GET /api/lic/reminders`, `GET /api/lic/alerts` | `web/src/screens/licences.tsx` | `lic08`, `lic06` | In progress (75%) |
| [LIC-03](#f-lic-03) Document vault per licence and renewal | `lic_file` | `POST /api/lic/licences/:id/files`, `GET /api/lic/files/:id`, `DELETE /api/lic/files/:id` | `web/src/screens/licences.tsx` | `lic03` | In progress (75%) |
| [LIC-04](#f-lic-04) Renewal workflow with history | `lic_renewal`, `lic_period` | `GET /api/lic/renewals`, `GET /api/lic/renewals/:id`, `POST /api/lic/renewals`, `PUT /api/lic/renewals/:id`, `POST /api/lic/renewals/:id/approve`, `POST /api/lic/renewals/:id/reject`, `POST /api/lic/renewals/:id/cancel` | `web/src/screens/licences.tsx` | `lic04` | In progress (75%) |
| [LIC-05](#f-lic-05) Fees and late fees to the books, prepaid spread | — | `POST /api/lic/renewals/:id/post`, `GET /api/lic/prepaid`, `POST /api/lic/prepaid/post` | `web/src/screens/licences.tsx` | `lic05` | In progress (55%) |
| [LIC-06](#f-lic-06) Conditions and licence returns | `lic_obligation`, `lic_obligation_done` | `GET /api/lic/returns`, `POST /api/lic/obligations`, `PUT /api/lic/obligations/:id`, `DELETE /api/lic/obligations/:id`, `POST /api/lic/obligations/:id/done`, `DELETE /api/lic/obligations/:id/done` | `web/src/screens/licences.tsx` | `lic06` | In progress (75%) |
| [LIC-07](#f-lic-07) Inspections, notices and penalties | `lic_inspection` | `GET /api/lic/inspections`, `POST /api/lic/inspections`, `PUT /api/lic/inspections/:id`, `POST /api/lic/inspections/:id/post` | `web/src/screens/licences.tsx` | `lic07` | In progress (75%) |
| [LIC-08](#f-lic-08) Dashboard, fees report and module | — | `GET /api/lic/dashboard`, `GET /api/lic/fees` | `web/src/screens/licences.tsx` | `lic08` | In progress (55%) |

<a id="t-2-2"></a>

## 2.2 Labour law compliance

Sellable module: **Labour Law Compliance** (`labour`; API `/api/labour`; needs hrms).

Migrations: `1350_labour.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [LBR-01](#f-lbr-01) Establishments, settings and applicability | `lab_settings`, `lab_establishment` | `GET /api/labour/settings`, `PUT /api/labour/settings`, `GET /api/labour/establishments`, `POST /api/labour/establishments`, `PUT /api/labour/establishments/:id`, `POST /api/labour/establishments/from-branches`, `GET /api/labour/applicability` | `web/src/screens/labour.tsx` | `lbr01` | In progress (75%) |
| [LBR-02](#f-lbr-02) Employee labour details | `lab_profile` | `GET /api/labour/people`, `PUT /api/labour/people/:id`, `POST /api/labour/people/from-letters` | `web/src/screens/labour.tsx` | `lbr02` | In progress (75%) |
| [LBR-03](#f-lbr-03) State minimum wages and the pay check | `lab_min_wage` | `GET /api/labour/min-wages`, `POST /api/labour/min-wages`, `PUT /api/labour/min-wages/:id`, `DELETE /api/labour/min-wages/:id`, `POST /api/labour/min-wages/import`, `GET /api/labour/min-wages/check` | `web/src/screens/labour.tsx` | `lbr03` | In progress (75%) |
| [LBR-04](#f-lbr-04) Statutory registers from HR and payroll | — | `GET /api/labour/registers`, `GET /api/labour/registers/:key` | `web/src/screens/labour.tsx` | `lbr04` | In progress (55%) |
| [LBR-05](#f-lbr-05) Contract labour (principal employer duties) | `lab_contractor`, `lab_contract_worker`, `lab_contract_month` | `GET /api/labour/contractors`, `POST /api/labour/contractors`, `PUT /api/labour/contractors/:id`, `GET /api/labour/contractors/:id/workers`, `POST /api/labour/contractors/:id/workers`, `PUT /api/labour/contract-workers/:id`, `PUT /api/labour/contractors/:id/months/:month`, `GET /api/labour/contractors/:id/months/:month/suggest` | `web/src/screens/labour.tsx` | `lbr05` | In progress (75%) |
| [LBR-06](#f-lbr-06) Bonus | `lab_bonus` | `GET /api/labour/bonus`, `POST /api/labour/bonus`, `POST /api/labour/bonus/:id/:action` | `web/src/screens/labour.tsx` | `lbr06` | In progress (75%) |
| [LBR-07](#f-lbr-07) Gratuity register and liability | — | `GET /api/labour/gratuity` | `web/src/screens/labour.tsx` | `lbr07` | In progress (55%) |
| [LBR-08](#f-lbr-08) Maternity benefit | `lab_maternity` | `GET /api/labour/maternity`, `POST /api/labour/maternity/preview`, `POST /api/labour/maternity`, `PUT /api/labour/maternity/:id` | `web/src/screens/labour.tsx` | `lbr08` | In progress (75%) |
| [LBR-09](#f-lbr-09) Accidents, inspections and labour returns | `lab_accident`, `lab_inspection`, `lab_filing` | `GET /api/labour/accidents`, `POST /api/labour/accidents`, `PUT /api/labour/accidents/:id`, `GET /api/labour/inspections`, `POST /api/labour/inspections`, `PUT /api/labour/inspections/:id`, `GET /api/labour/dues`, `PUT /api/labour/filings` | `web/src/screens/labour.tsx` | `lbr09` | In progress (75%) |
| [LBR-10](#f-lbr-10) Labour code checks and dashboard | — | `GET /api/labour/checks`, `GET /api/labour/dashboard` | `web/src/screens/labour.tsx` | `lbr10` | In progress (55%) |

<a id="t-3"></a>

# 3 Finance

<a id="t-3-1"></a>

## 3.1 Treasury

Sellable module: **Treasury** (`treasury`; API `/api/treasury`).

Migrations: `154_treasury.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [TRY-01](#f-try-01) Loans and credit limits | `borrowing` | `GET /api/treasury/loans`, `POST /api/treasury/loans`, `PUT /api/treasury/loans/:id`, `GET /api/treasury/loans/:id`, `POST /api/treasury/loans/:id/disburse`, `POST /api/treasury/loans/:id/repay`, `POST /api/treasury/loans/:id/interest`, `GET /api/treasury/covenants`, `GET /api/treasury/summary` | `web/src/screens/treasury.tsx` | `treasury` | In progress (75%) |
| [TRY-02](#f-try-02) Drawing power and stock statement | `dp_statement` | `GET /api/treasury/dp`, `GET /api/treasury/dp-statements`, `POST /api/treasury/dp-statements`, `POST /api/treasury/dp-statements/:id/submit` | `web/src/screens/treasury.tsx` | `treasury` | In progress (75%) |
| [TRY-03](#f-try-03) Letters of credit and bank guarantees | `lc_bg` | `GET /api/treasury/instruments`, `POST /api/treasury/instruments`, `POST /api/treasury/instruments/:id/close` | `web/src/screens/treasury.tsx` | `treasury` | In progress (75%) |
| [TRY-04](#f-try-04) Deposits and investments | `investment`, `investment_accrual` | `GET /api/treasury/investments`, `POST /api/treasury/investments`, `PUT /api/treasury/investments/:id/nav`, `POST /api/treasury/investments/:id/accrue`, `POST /api/treasury/investments/:id/close` | `web/src/screens/treasury.tsx` | `treasury` | In progress (75%) |

<a id="t-3-2"></a>

## 3.2 Costing and MIS

Sellable module: **Costing and MIS** (`costing`; API `/api/costing`).

Migrations: `157_costing.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [CST-01](#f-cst-01) Standard costing and variances | `std_cost` | `GET /api/costing/standards`, `POST /api/costing/standards`, `POST /api/costing/standards/preview`, `GET /api/costing/variance` | `web/src/screens/costing.tsx` | `cost` | In progress (75%) |
| [CST-02](#f-cst-02) Plant and product profitability | `std_cost` | `GET /api/costing/profitability` | `web/src/screens/costing.tsx` | `cost` | In progress (75%) |
| [CST-03](#f-cst-03) Board MIS pack | `mis_pack` | `GET /api/costing/mis/:month`, `POST /api/costing/mis/:month`, `POST /api/costing/mis/:month/final`, `POST /api/costing/mis/:month/draft-commentary` | `web/src/screens/costing.tsx` | `cost` | In progress (75%) |

<a id="t-3-3"></a>

## 3.3 Internal audit

Sellable module: **Internal Audit** (`audit`; API `/api/audit/caro`, `/api/audit/controls`, `/api/audit/duties`, `/api/audit/queries`, `/api/audit/summary`).

Migrations: `159_internal_audit.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [IA-01](#f-ia-01) Risks and controls (IFC) | `risk_control`, `control_test` | `GET /api/audit/controls`, `POST /api/audit/controls`, `PUT /api/audit/controls/:id`, `POST /api/audit/controls/:id/tests` | `web/src/screens/internalaudit.tsx` | `ia` | In progress (75%) |
| [IA-02](#f-ia-02) CARO 2020 checklist | `caro_item` | `GET /api/audit/caro`, `PUT /api/audit/caro/:clause` | `web/src/screens/internalaudit.tsx` | `ia` | In progress (75%) |
| [IA-03](#f-ia-03) Duties check and audit queries | `audit_query` | `GET /api/audit/duties`, `GET /api/audit/queries`, `POST /api/audit/queries`, `POST /api/audit/queries/:id/answer`, `POST /api/audit/queries/:id/close`, `POST /api/audit/queries/:id/reopen` | `web/src/screens/internalaudit.tsx` | `ia` | In progress (75%) |

<a id="t-3-4"></a>

## 3.4 Company secretarial

Sellable module: **Company Secretarial** (`secretarial`; API `/api/cs`).

Migrations: `163_secretarial.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [CS-01](#f-cs-01) Meetings and minutes | `cs_director`, `cs_meeting` | `GET /api/cs/directors`, `POST /api/cs/directors`, `POST /api/cs/meetings`, `POST /api/cs/meetings/:id/held`, `POST /api/cs/meetings/:id/sign`, `GET /api/cs/checks` | `web/src/screens/secretarial.tsx` | `cs` | In progress (75%) |
| [CS-02](#f-cs-02) Statutory registers and MCA filings | `cs_register`, `cs_filing` | `GET /api/cs/registers`, `POST /api/cs/registers`, `GET /api/cs/calendar`, `POST /api/cs/filings` | `web/src/screens/secretarial.tsx` | `cs` | In progress (75%) |

<a id="t-3-5"></a>

## 3.5 Documents

Sellable module: **Documents** (`documents`; API `/api/documents`).

Migrations: `164_documents.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [DOC-01](#f-doc-01) Document vault with expiry | `doc_item`, `doc_version` | `GET /api/documents`, `POST /api/documents`, `PUT /api/documents/:id`, `POST /api/documents/:id/versions`, `GET /api/documents/:id/versions/:v/file`, `POST /api/documents/:id/archive` | `web/src/screens/documents.tsx` | `doc` | In progress (75%) |
| [DOC-02](#f-doc-02) Document approvals | `doc_approval` | `POST /api/documents/:id/approvals`, `GET /api/documents/approvals/list`, `POST /api/documents/approvals/:id/decide`, `POST /api/documents/approvals/:id/recall` | `web/src/screens/documents.tsx` | `doc` | In progress (75%) |

<a id="t-3-6"></a>

## 3.6 Capex projects

Sellable module: **Capex** (`capex`; API `/api/capex`; needs assets).

Migrations: `166_capex.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [CPX-01](#f-cpx-01) Capex projects | `capex_project`, `capex_capitalisation` | `GET /api/capex/projects`, `POST /api/capex/projects`, `PUT /api/capex/projects/:id/tag`, `POST /api/capex/projects/:id/capitalise`, `POST /api/capex/projects/:id/close` | `web/src/screens/capex.tsx` | `cpx` | In progress (75%) |

<a id="t-3-7"></a>

## 3.7 TReDS

Sellable module: **TReDS** (`treds`; API `/api/trd`).

Migrations: `1500_treds.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [TRD-01](#f-trd-01) Platforms and parties | `trd_platform`, `trd_counterparty`, `trd_setting` | `GET /api/trd/meta`, `GET /api/trd/platforms`, `POST /api/trd/platforms`, `PUT /api/trd/platforms/:id`, `GET /api/trd/parties`, `POST /api/trd/parties`, `DELETE /api/trd/parties/:id`, `PUT /api/trd/settings` | `web/src/screens/treds.tsx` | `trd02` | In progress (75%) |
| [TRD-02](#f-trd-02) Factoring units from open invoices | `trd_unit`, `trd_unit_bill` | `GET /api/trd/bills`, `GET /api/trd/units`, `GET /api/trd/units/:id`, `POST /api/trd/units`, `POST /api/trd/units/:id/status`, `DELETE /api/trd/units/:id` | `web/src/screens/treds.tsx` | `trd02` | In progress (75%) |
| [TRD-03](#f-trd-03) Financier bids and the best one | `trd_bid` | `POST /api/trd/units/:id/bids`, `DELETE /api/trd/bids/:id`, `GET /api/trd/units/:id` | `web/src/screens/treds.tsx` | `trd01`, `trd03` | In progress (75%) |
| [TRD-04](#f-trd-04) Financing posted without recourse | — | `POST /api/trd/units/:id/finance`, `POST /api/trd/units/:id/settle` | `web/src/screens/treds.tsx` | `trd03` | In progress (55%) |
| [TRD-05](#f-trd-05) Supplier units: accept and pay | — | `POST /api/trd/units (side buy)`, `POST /api/trd/units/:id/status`, `POST /api/trd/units/:id/finance`, `POST /api/trd/units/:id/settle` | `web/src/screens/treds.tsx` | `trd05` | In progress (35%) |
| [TRD-06](#f-trd-06) Dues, calendar and alerts | — | `GET /api/trd/alerts`, `GET /api/compliance/calendar` | `web/src/screens/treds.tsx` | `trd05` | In progress (55%) |
| [TRD-07](#f-trd-07) TReDS dashboard and invoices worth discounting | — | `GET /api/trd/dashboard` | `web/src/screens/treds.tsx` | `trd07` | In progress (55%) |

<a id="t-3-8"></a>

## 3.8 Loans and subsidies

Sellable module: **Loans and Subsidies** (`loansubsidy`; API `/api/lns`; needs treasury).

Migrations: `1550_loans_subsidies.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [LNS-01](#f-lns-01) Subsidy and incentive claims | `lns_claim` | `GET /api/lns/meta`, `GET /api/lns/claims`, `GET /api/lns/claims/:id`, `POST /api/lns/claims`, `PUT /api/lns/claims/:id`, `DELETE /api/lns/claims/:id`, `POST /api/lns/claims/:id/status` | `web/src/screens/loansubsidy.tsx` | `lns01`, `lns02` | In progress (75%) |
| [LNS-02](#f-lns-02) Subsidy accounting | `lns_move` | `POST /api/lns/claims/:id/receive`, `POST /api/lns/claims/:id/release`, `POST /api/lns/claims/:id/clawback` | `web/src/screens/loansubsidy.tsx` | `lns02`, `lns04` | In progress (75%) |
| [LNS-03](#f-lns-03) Interest subvention from the loan | — | `GET /api/lns/claims/:id/subvention` | `web/src/screens/loansubsidy.tsx` | `lns01`, `lns03` | In progress (55%) |
| [LNS-04](#f-lns-04) PMEGP margin money | — | `POST /api/lns/claims/:id/receive`, `POST /api/lns/claims/:id/adjust` | `web/src/screens/loansubsidy.tsx` | `lns04` | In progress (55%) |
| [LNS-05](#f-lns-05) Credit guarantees and fees | `lns_guarantee`, `lns_guarantee_fee` | `GET /api/lns/guarantees`, `GET /api/lns/guarantee-rate`, `POST /api/lns/guarantees`, `POST /api/lns/guarantees/:id/status`, `POST /api/lns/guarantees/:id/pay` | `web/src/screens/loansubsidy.tsx` | `lns01`, `lns05` | In progress (75%) |
| [LNS-06](#f-lns-06) Loan applications | `lns_application` | `GET /api/lns/applications`, `GET /api/lns/docs`, `POST /api/lns/applications`, `POST /api/lns/applications/:id/docs`, `POST /api/lns/applications/:id/status`, `POST /api/lns/applications/:id/book` | `web/src/screens/loansubsidy.tsx` | `lns06` | In progress (75%) |
| [LNS-07](#f-lns-07) Conditions, calendar, alerts, dashboard | `lns_condition` | `POST /api/lns/claims/:id/conditions`, `POST /api/lns/conditions/:id/done`, `DELETE /api/lns/conditions/:id`, `GET /api/lns/dashboard`, `GET /api/lns/alerts`, `GET /api/compliance/calendar` | `web/src/screens/loansubsidy.tsx` | `lns02`, `lns03`, `lns07` | In progress (75%) |

<a id="t-4"></a>

# 4 Sales

<a id="t-4-1"></a>

## 4.1 Sales and billing

Sellable modules: **Accounting Core** (`core`) · **Sales and Billing** (`sales`; API `/api/recurring`, `/api/price-lists`, `/api/schemes`, `/api/margin`) · **Field and Van Sales** (`fieldsales`; API `/api/van`; needs sales, inventory).

Migrations: `001_platform.sql`, `003_accounting.sql`, `017_reminders.sql`, `019_stock.sql`, `020_orders.sql`, `026_price_lists_schemes.sql`, `032_recurring.sql`, `034_promises.sql`, `065_salesman.sql`, `084_portal.sql`, `085_dsc.sql`, `1600_party_addresses.sql`, `300_invoice_mail.sql`, `301_print_templates.sql`, `404_van_sales.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [SAL-01](#f-sal-01) Quotations and sales orders | `trade_doc`, `trade_doc_line` | `POST /api/orders`, `GET /api/orders/:id`, `GET /api/orders/pending` | `web/src/screens/orders.tsx` | `ord.sales` | In progress (75%) |
| [SAL-02](#f-sal-02) Delivery challans | `stock_move`, `trade_doc` | `POST /api/orders`, `POST /api/orders/:id/cancel` | `web/src/screens/orders.tsx` | `ord.sales`, `ord.credit` | In progress (75%) |
| [SAL-03](#f-sal-03) GST invoice, bill of supply, export invoice | `voucher_item` | `GET /api/invoices/:id`, `POST /api/invoices`, `PUT /api/invoices/:id` | `web/src/screens/invoice.tsx` | `inv.edit`, `inv.negative`, `inv.sales` (0 pass) | In progress (75%) |
| [SAL-04](#f-sal-04) Credit and debit notes | `ledger`, `voucher` | `POST /api/returns`, `GET /api/returns/source/:id` | `web/src/screens/invoice.tsx` | `inv.returns` (2 pass) | Built |
| [SAL-05](#f-sal-05) Recurring invoices | `recurring_invoice`, `recurring_run` | `GET /api/recurring`, `POST /api/recurring`, `POST /api/recurring/:id/status`, `POST /api/recurring/run` | `web/src/screens/recurring.tsx` | `sal.recurring` | In progress (75%) |
| [SAL-06](#f-sal-06) Price lists and customer-wise rates | `price_list`, `price_list_item` | `POST /api/price-lists`, `PUT /api/price-lists/:id/items`, `POST /api/prices/quote` | `web/src/screens/invoice.tsx`, `web/src/screens/prices.tsx` | `price.lists`, `price.below` | In progress (75%) |
| [SAL-07](#f-sal-07) Schemes, discounts and free quantity | `scheme` | `POST /api/schemes`, `POST /api/prices/quote` | `web/src/screens/invoice.tsx`, `web/src/screens/prices.tsx` | `price.schemes`, `price.below` | In progress (75%) |
| [SAL-08](#f-sal-08) Credit limit check | `ledger` | `POST /api/invoices`, `POST /api/orders` | `web/src/screens/invoice.tsx`, `web/src/screens/orders.tsx` | `ord.credit` | In progress (75%) |
| [SAL-09](#f-sal-09) UPI QR and payment links | `setting_default` | `PUT /api/settings/:key`, `GET /api/invoices/:id` | `web/src/screens/invoice.tsx`, `web/src/screens/settings.tsx` | `sal.upi`, `set.edit` | In progress (75%) |
| [SAL-10](#f-sal-10) WhatsApp and email sharing | `mail_setting`, `mail_log`, `party_reminder` | `PUT /api/mail/settings`, `POST /api/mail/test`, `POST /api/mail/invoice/:id`, `POST /api/mail/reminder/:ledger`, `POST /api/mail/share`, `GET /api/mail/log`, `POST /api/mail/log/:id/retry` | `web/src/screens/mail.tsx`, `web/src/screens/invoice.tsx`, `web/src/screens/reminders.tsx` | `mail` | In progress (75%) |
| [SAL-11](#f-sal-11) Custom invoice templates | `print_template`, `print_template_party` | `GET /api/print-templates`, `POST /api/print-templates`, `PUT /api/print-templates/:id`, `PUT /api/print-templates/:id/:which`, `GET /api/print-templates/for/:voucher`, `POST /api/invoices/:id/pdf` | `web/src/screens/printtemplates.tsx`, `web/src/screens/invoice.tsx` | `mail` | In progress (75%) |
| [SAL-12](#f-sal-12) Salesman, beat and commission | `beat`, `commission_run`, `salesman` | `GET /api/salesmen`, `POST /api/salesmen`, `GET /api/beats`, `POST /api/beats`, `GET /api/beats/plan`, `GET /api/salesmen/commission`, `POST /api/salesmen/:id/commission/post` | `web/src/screens/salesmen.tsx` | `salesmen` | In progress (75%) |
| [SAL-13](#f-sal-13) Customer portal | `portal_link`, `portal_notice` | `GET /api/portal/v/:token`, `POST /api/portal/v/:token/paid`, `POST /api/portal/links`, `POST /api/portal/notices/:id/post` | `web/src/screens/portal.tsx` | `portal` | In progress (75%) |
| [SAL-14](#f-sal-14) Digital signature on invoices | `company_dsc`, `signed_doc` | `POST /api/dsc`, `POST /api/invoices/:id/pdf`, `POST /api/dsc/verify` | `web/src/screens/dsc.tsx` | `dsc` | In progress (75%) |
| [SAL-15](#f-sal-15) Collections dashboard | `payment_promise` | `GET /api/collections`, `GET /api/collections/promises`, `POST /api/collections/promises` | `web/src/screens/collections.tsx` | `sal.collections` | In progress (75%) |
| [SAL-31](#f-sal-31) Field and van sales: beats, outlet calls, van stock, collections on mobile | `beat_call`, `van_day` | `GET /api/van/salesmen`, `PUT /api/van/salesmen/:id`, `PUT /api/van/beats/:id/sequence`, `GET /api/van/today`, `GET /api/van/calls`, `POST /api/van/calls`, `POST /api/van/calls/:id/:action`, `GET /api/van/days`, `POST /api/van/days`, `POST /api/van/days/:id/close`, `GET /api/van/performance` | `web/src/screens/vansales.tsx`, `web/src/screens/mobile.tsx` | `van.` | In progress (75%) |
| [FLW-01](#f-flw-01) Next document in one click | — | `GET /api/orders/pending` | `web/src/screens/docview.tsx` | `flw01` | In progress (30%) |
| [FLW-02](#f-flw-02) Copy as new | — | `GET /api/invoices/:id/edit` | `web/src/screens/invoiceprint.tsx` | `flw02` | In progress (30%) |
| [FLW-04](#f-flw-04) Bill to / Ship to (delivery addresses) | `party_address` | `GET /api/ledgers/:id/addresses`, `POST /api/ledgers/:id/addresses`, `PUT /api/party-addresses/:id`, `DELETE /api/party-addresses/:id` | `web/src/screens/ledgers.tsx` | `flw04` | In progress (75%) |
| [FLW-05](#f-flw-05) Receive payment / pay bill from the invoice | — | `GET /api/ledgers/:id/pending-bills` | `web/src/screens/invoiceprint.tsx` | `flw05` | In progress (30%) |
| [FLW-07](#f-flw-07) Place of supply from the delivery address | — | `GET /api/ledgers/:id/addresses` | `web/src/screens/salesinvoice.tsx` | `flw07` | In progress (30%) |
| [FLW-08](#f-flw-08) Statement of account by print, PDF, email or WhatsApp | `mail_log` | `GET /api/statements/:ledger`, `GET /api/statements/:ledger/pdf`, `POST /api/mail/statement/:ledger` | `web/src/screens/statement.tsx` | `flw08` | In progress (75%) |
| [FLW-09](#f-flw-09) Send the receipt after saving | `mail_log` | `POST /api/mail/receipt/:id` | `web/src/screens/voucherprint.tsx` | `flw09` | In progress (75%) |

<a id="t-4-2"></a>

## 4.2 POS

Sellable module: **POS Counter** (`pos`; API `/api/pos`; needs sales, inventory).

Migrations: `004_items.sql`, `077_pos.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [POS-01](#f-pos-01) Fast counter billing | `pos_bill`, `pos_counter` | `POST /api/pos/bills`, `GET /api/pos/setup` | `web/src/screens/pos.tsx` | `pos` | In progress (75%) |
| [POS-02](#f-pos-02) Barcode scan billing | `item_unit` | `GET /api/pos/setup` | `web/src/screens/pos.tsx` | `pos` | In progress (75%) |
| [POS-03](#f-pos-03) Cash drawer and day-end closing | `pos_cash_move`, `pos_shift` | `POST /api/pos/shifts/:id/close`, `POST /api/pos/shifts/:id/cash`, `GET /api/pos/shifts/:id/report` | `web/src/screens/pos.tsx` | `pos` | In progress (75%) |
| [POS-04](#f-pos-04) Offline POS | `pos_bill` | `POST /api/pos/bills` | `web/src/screens/pos.tsx` | `pos` | In progress (75%) |

<a id="t-4-3"></a>

## 4.3 CRM

Sellable module: **CRM** (`crm`; API `/api/crm`, `/api/leads`).

Migrations: `070_crm.sql`, `170_crm_more.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [CRM-01](#f-crm-01) Leads and follow-ups | `lead`, `lead_activity` | `GET /api/leads`, `POST /api/leads`, `GET /api/leads/:id`, `POST /api/leads/:id/activity`, `POST /api/leads/:id/customer` | `web/src/screens/leads.tsx` | `crm` | In progress (75%) |
| [CRM-02](#f-crm-02) Sales pipeline | `lead` | `POST /api/leads/:id/stage`, `GET /api/crm/pipeline` | `web/src/screens/pipeline.tsx` | `crm` | In progress (75%) |
| [CRM-03](#f-crm-03) Quote-to-order conversion | `lead` | `POST /api/leads/:id/quote` | `web/src/screens/leads.tsx` | `crm` | In progress (75%) |
| [CRM-04](#f-crm-04) Customer 360 | `crm_contact`, `crm_note` | `GET /api/crm/accounts`, `GET /api/crm/accounts/:id`, `POST /api/crm/contacts`, `PUT /api/crm/contacts/:id`, `POST /api/crm/accounts/:id/note`, `GET /api/crm/birthdays` | `web/src/screens/crmmore.tsx` | `crm` | In progress (50%) |
| [CRM-05](#f-crm-05) Tasks and calendar | `crm_task` | `GET /api/crm/tasks`, `POST /api/crm/tasks`, `PUT /api/crm/tasks/:id`, `POST /api/crm/tasks/:id/:act`, `GET /api/crm/agenda`, `GET /api/crm/people` | `web/src/screens/crmmore.tsx` | `crm` | In progress (50%) |
| [CRM-06](#f-crm-06) Campaigns and lead capture | `crm_campaign` | `GET /api/crm/campaigns`, `POST /api/crm/campaigns`, `PUT /api/crm/campaigns/:id`, `POST /api/crm/campaigns/:id/form`, `POST /api/crm/campaigns/:id/leads`, `POST /api/portal/enquiry/:token` | `web/src/screens/crmmore.tsx` | `crm` | In progress (50%) |
| [CRM-07](#f-crm-07) Forecast, targets and win/loss | `crm_target` | `PUT /api/leads/:id/forecast`, `GET /api/crm/forecast`, `GET /api/crm/targets`, `PUT /api/crm/targets`, `GET /api/crm/winloss` | `web/src/screens/crmmore.tsx` | `crm` | In progress (50%) |

<a id="t-4-4"></a>

## 4.4 Projects and services

Sellable module: **Projects and Timesheets** (`projects`; API `/api/projects`, `/api/timesheets`).

Migrations: `072_projects.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [PRJ-01](#f-prj-01) Projects and tasks | `project`, `project_task` | `GET /api/projects`, `POST /api/projects`, `GET /api/projects/:id`, `POST /api/projects/:id/tasks`, `DELETE /api/projects/:id/tasks/:task` | `web/src/screens/projects.tsx` | `projects` | In progress (75%) |
| [PRJ-02](#f-prj-02) Timesheets | `staff_rate`, `timesheet` | `GET /api/timesheets`, `POST /api/timesheets`, `DELETE /api/timesheets/:id`, `GET /api/people`, `PUT /api/people/:id/rate` | `web/src/screens/timesheets.tsx` | `projects` | In progress (75%) |
| [PRJ-03](#f-prj-03) Milestone and retainer billing | `project_bill` | `GET /api/projects/:id/to-bill`, `POST /api/projects/:id/bill` | `web/src/screens/projects.tsx` | `projects` | In progress (75%) |
| [PRJ-04](#f-prj-04) Project profitability | `project` | `GET /api/projects` | `web/src/screens/projects.tsx` | `projects` | In progress (75%) |

<a id="t-4-5"></a>

## 4.5 Exports and imports

Sellable module: **Exports and Imports** (`exim`; API `/api/exim`).

Migrations: `155_exim.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [EXM-01](#f-exm-01) Export documents and LUT | `exim_lut`, `shipping_bill` | `GET /api/exim/lut`, `POST /api/exim/lut`, `GET /api/exim/exports`, `POST /api/exim/shipping-bills` | `web/src/screens/exim.tsx` | `exim` | In progress (75%) |
| [EXM-02](#f-exm-02) Export incentives | `shipping_bill` | `GET /api/exim/incentives`, `POST /api/exim/shipping-bills/:id/accrue`, `POST /api/exim/shipping-bills/:id/receive` | `web/src/screens/exim.tsx` | `exim` | In progress (75%) |
| [EXM-03](#f-exm-03) Foreign payment tracking | `import_payment`, `import_settlement` | `POST /api/exim/shipping-bills/:id/realise`, `GET /api/exim/imports`, `POST /api/exim/imports/:id/payments` | `web/src/screens/exim.tsx` | `exim` | In progress (75%) |
| [EXM-04](#f-exm-04) Advance Authorisation and EPCG | `exim_licence` | `GET /api/exim/licences`, `POST /api/exim/licences`, `POST /api/exim/licences/:id/close` | `web/src/screens/exim.tsx` | `exim` | In progress (75%) |

<a id="t-4-6"></a>

## 4.6 Dealer management

Sellable module: **Dealer Management** (`dealers`; API `/api/dealers`, `/api/dealers-summary`, `/api/dealer-orders`, `/api/dealer-claims`, `/api/dealer-schemes`, `/api/dealer-secondary`, `/api/dealer-applications`, `/api/dealer-apply-link`, `/api/dealer-payments`, `/api/dealer-returns`, `/api/dms`, `/api/field`; needs sales).

Migrations: `167_dealers.sql`, `169_dealer_more.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [DMS-01](#f-dms-01) Dealer ordering | `dealer`, `dealer_order` | `GET /api/dealers`, `POST /api/dealers`, `PUT /api/dealers/:id`, `POST /api/dealers/:id/link`, `DELETE /api/dealers/:id/link`, `GET /api/dealer-orders`, `POST /api/dealer-orders`, `POST /api/dealer-orders/:id/:act`, `GET /api/portal/dealer/:token`, `POST /api/portal/dealer/:token` | `web/src/screens/dealers.tsx` | `dms` | In progress (75%) |
| [DMS-02](#f-dms-02) Secondary sales and dealer stock | `dealer_sale`, `dealer_stock_count` | `POST /api/dealers/:id/sales`, `GET /api/dealers/:id/sales`, `PUT /api/dealers/:id/stock-count`, `GET /api/dealers/:id/stock`, `GET /api/dealer-secondary`, `POST /api/portal/dealer/:token/sale` | `web/src/screens/dealers.tsx` | `dms` | In progress (75%) |
| [DMS-03](#f-dms-03) Scheme claims and settlement | `dealer_scheme`, `dealer_claim` | `GET /api/dealer-schemes`, `POST /api/dealer-schemes`, `POST /api/dealer-schemes/:id/close`, `GET /api/dealer-schemes/progress`, `GET /api/dealer-claims`, `POST /api/dealer-claims`, `POST /api/dealer-claims/:id/:act`, `POST /api/portal/dealer/:token/claim` | `web/src/screens/dealers.tsx` | `dms` | In progress (75%) |
| [DMS-04](#f-dms-04) Field force visits | `field_visit` | `GET /api/field/visits`, `POST /api/field/visits`, `POST /api/field/visits/:id/out`, `GET /api/field/beat`, `GET /api/field/summary` | `web/src/screens/dealers.tsx` | `dms` | In progress (75%) |
| [DMS-05](#f-dms-05) Dealer onboarding and KYC | `dealer_application`, `dealer_application_doc`, `dealer_apply_link` | `POST /api/dealer-apply-link`, `GET /api/portal/dealer-apply/:token`, `POST /api/portal/dealer-apply/:token`, `GET /api/dealer-applications`, `GET /api/dealer-applications/:id`, `POST /api/dealer-applications/:id/approve`, `POST /api/dealer-applications/:id/reject` | `web/src/screens/dealermore.tsx` | `dms` | In progress (50%) |
| [DMS-06](#f-dms-06) Territories and targets | `dms_territory`, `dms_dealer_area`, `dms_target` | `GET /api/dms/territories`, `POST /api/dms/territories`, `PUT /api/dms/dealer-area`, `GET /api/dms/targets`, `PUT /api/dms/targets`, `POST /api/dms/targets/copy` | `web/src/screens/dealermore.tsx` | `dms` | In progress (50%) |
| [DMS-07](#f-dms-07) Dealer returns | `dealer_return` | `POST /api/portal/dealer/:token/return`, `GET /api/dealer-returns`, `POST /api/dealer-returns`, `GET /api/dealer-returns/:id/plan`, `POST /api/dealer-returns/:id/:act` | `web/src/screens/dealermore.tsx` | `dms` | In progress (50%) |
| [DMS-08](#f-dms-08) Dealer account and payments | `dealer_payment_note` | `GET /api/portal/dealer/:token/account`, `POST /api/portal/dealer/:token/payment`, `GET /api/dealer-payments`, `POST /api/dealer-payments/:id/:act`, `GET /api/dealers/:id/statement`, `GET /api/dms/more-summary` | `web/src/screens/dealermore.tsx` | `dms` | In progress (50%) |

<a id="t-4-7"></a>

## 4.7 Service and warranty

Sellable module: **Service and Warranty** (`service`; API `/api/service`).

Migrations: `160_service.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [SVC-01](#f-svc-01) AMC and service contracts | `service_contract`, `service_contract_bill` | `GET /api/service/contracts`, `POST /api/service/contracts`, `POST /api/service/contracts/:id/bill`, `POST /api/service/contracts/:id/renew`, `POST /api/service/contracts/:id/cancel` | `web/src/screens/service.tsx` | `svc` | In progress (75%) |
| [SVC-02](#f-svc-02) Warranty registration and claims | `warranty` | `GET /api/service/warranties`, `POST /api/service/warranties/pull`, `POST /api/service/warranties`, `POST /api/service/warranties/:id/void`, `GET /api/service/cover` | `web/src/screens/service.tsx` | `svc` | In progress (75%) |
| [SVC-03](#f-svc-03) Service tickets and engineer visits | `service_ticket` | `POST /api/service/tickets`, `POST /api/service/tickets/:id/assign`, `POST /api/service/tickets/:id/spares`, `POST /api/service/tickets/:id/resolve`, `POST /api/service/tickets/:id/close`, `GET /api/service/analysis` | `web/src/screens/service.tsx` | `svc` | In progress (75%) |
| [SVC-04](#f-svc-04) Complaints and CAPA | `complaint` | `GET /api/service/complaints`, `POST /api/service/complaints`, `PUT /api/service/complaints/:id`, `POST /api/service/complaints/:id/close` | `web/src/screens/service.tsx` | `svc` | In progress (75%) |

<a id="t-4-8"></a>

## 4.8 Subscriptions

Sellable module: **Subscriptions and Recurring Billing** (`subscriptions`; API `/api/subs`; needs sales).

Migrations: `800_subscriptions.sql`, `801_subscriptions_2.sql`, `802_subscriptions_portal.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [SUB-01](#f-sub-01) Plans, add-ons and coupons | `sub_plan`, `sub_coupon` | `GET /api/subs/plans`, `POST /api/subs/plans`, `POST /api/subs/coupons` | `web/src/screens/subs.tsx` | `subs01` | In progress (75%) |
| [SUB-02](#f-sub-02) Subscriptions and contracts | `sub_subscription`, `sub_line`, `sub_event` | `GET /api/subs`, `POST /api/subs`, `POST /api/subs/:id/pause`, `POST /api/subs/:id/cancel` | `web/src/screens/subs.tsx` | `subs02` | In progress (75%) |
| [SUB-03](#f-sub-03) Recurring billing runs | `sub_bill`, `sub_bill_line`, `sub_run`, `sub_setting` | `GET /api/subs/billing/preview`, `POST /api/subs/billing/run`, `GET /api/subs/bills` | `web/src/screens/subs.tsx` | `subs03` | In progress (75%) |
| [SUB-04](#f-sub-04) Plan changes with proration | `sub_bill_line` | `POST /api/subs/:id/change` | `web/src/screens/subs.tsx` | `subs04` | In progress (75%) |
| [SUB-05](#f-sub-05) Usage and meter billing | `sub_usage` | `POST /api/subs/usage` | `web/src/screens/subs.tsx` | `subs05` | In progress (75%) |
| [SUB-06](#f-sub-06) Renewal worklist, reminders and quotes | `sub_reminder` | `GET /api/subs/renewals` | `web/src/screens/subs.tsx` | `subs06` | In progress (75%) |
| [SUB-07](#f-sub-07) Mandates, collections and dunning | `sub_mandate` | `POST /api/subs/dunning/run` | `web/src/screens/subs.tsx` | `subs07` | In progress (75%) |
| [SUB-08](#f-sub-08) Revenue recognition (Ind AS 115) | `sub_revrec` | `POST /api/subs/revrec/post` | `web/src/screens/subs.tsx` | `subs08` | In progress (75%) |
| [SUB-09](#f-sub-09) Customer self-service and sign-up pages | `sub_request`, `sub_signup_page`, `sub_signup` | `POST /api/subs-portal/v/:token/request`, `POST /api/subs-portal/s/:key` | `web/src/screens/subs.tsx` | `subs09` | In progress (75%) |
| [SUB-10](#f-sub-10) MRR, ARR, churn and retention analytics | `sub_line` | `GET /api/subs/analytics` | `web/src/screens/subs.tsx` | `subs10` | In progress (75%) |

<a id="t-4-9"></a>

## 4.9 Customer portal

Sellable module: **Customer Portal** (`customerportal`; API `/api/cportal`; needs sales).

Migrations: `1150_customer_portal.sql`, `850_helpdesk.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [CPT-01](#f-cpt-01) Customer sign-ins | `cp_login`, `cp_session` | `POST /api/cp/login`, `GET /api/cp/me`, `POST /api/cp/invite/:token`, `POST /api/cp/users`, `GET /api/cportal/logins`, `POST /api/cportal/logins` | `web/src/screens/cportal.tsx`, `web/src/screens/customerapp.tsx` | `cpt01` | In progress (75%) |
| [CPT-02](#f-cpt-02) Account, statement and ageing | `cp_event` | `GET /api/cp/home`, `GET /api/cp/invoices`, `GET /api/cp/invoices/:id/pdf`, `GET /api/cp/statement`, `GET /api/cp/ageing`, `GET /api/cp/receipts` | `web/src/screens/customerapp.tsx` | `cpt02` | In progress (75%) |
| [CPT-03](#f-cpt-03) Pay online | `cp_payment`, `cp_webhook` | `POST /api/cp/pay`, `POST /api/cp/gateway/:hook`, `GET /api/cportal/payments`, `POST /api/cportal/payments/:id/post` | `web/src/screens/cportal.tsx`, `web/src/screens/customerapp.tsx` | `cpt03` | In progress (75%) |
| [CPT-04](#f-cpt-04) Quotations and orders | `cp_quote_reply`, `cp_reorder` | `GET /api/cp/quotes`, `POST /api/cp/quotes/:id/reply`, `GET /api/cp/orders`, `POST /api/cp/reorders`, `POST /api/cportal/quotes/:id/order`, `POST /api/cportal/reorders/:id/:act` | `web/src/screens/cportal.tsx`, `web/src/screens/customerapp.tsx` | `cpt04` | In progress (75%) |
| [CPT-05](#f-cpt-05) Form 16A, balance confirmations, documents | `cp_tds`, `cp_confirm`, `cp_doc` | `POST /api/cp/tds`, `POST /api/cportal/tds/:id/:act`, `POST /api/cportal/confirmations`, `POST /api/cp/confirmations/:id`, `POST /api/cp/docs`, `POST /api/cportal/docs` | `web/src/screens/cportal.tsx`, `web/src/screens/customerapp.tsx` | `cpt05` | In progress (75%) |
| [CPT-06](#f-cpt-06) Disputes | `cp_dispute` | `POST /api/cp/disputes`, `POST /api/cp/disputes/:id/reply`, `GET /api/cportal/disputes`, `POST /api/cportal/disputes/:id/:act` | `web/src/screens/cportal.tsx`, `web/src/screens/customerapp.tsx` | `cpt06` | In progress (75%) |
| [CPT-07](#f-cpt-07) One place for other modules | `hd_ticket` | `GET /api/cp/via/:mod`, `GET /api/cp/tickets`, `POST /api/cp/tickets`, `POST /api/cp/tickets/:id/reply` | `web/src/screens/customerapp.tsx` | `cpt07` | In progress (75%) |
| [CPT-08](#f-cpt-08) Seller side and module | `cp_setting` | `GET /api/cportal/inbox`, `GET /api/cportal/activity`, `PUT /api/cportal/settings` | `web/src/screens/cportal.tsx` | `cpt08` | In progress (75%) |

<a id="t-4-10"></a>

## 4.10 Appointments

Sellable module: **Appointments** (`appointments`; API `/api/apt`).

Migrations: `1400_appointments_planning.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [APT-01](#f-apt-01) Appointment types, staff hours and resources | `apt_setting`, `apt_type`, `apt_type_staff`, `apt_type_resource`, `apt_hours`, `apt_block`, `apt_resource` | `GET /api/apt/settings`, `PUT /api/apt/settings`, `POST /api/apt/settings/new-link`, `GET /api/apt/lists`, `GET /api/apt/types`, `POST /api/apt/types`, `PUT /api/apt/types/:id`, `GET /api/apt/hours`, `PUT /api/apt/hours/:emp`, `POST /api/apt/blocks`, `POST /api/apt/resources` | `web/src/screens/apt.tsx` | `apt01`, `apt.rules` | In progress (50%) |
| [APT-02](#f-apt-02) Free times that respect HR leave, holidays, shifts and rooms | `apt_booking` | `GET /api/apt/slots`, `GET /api/apt/calendar` | `web/src/screens/apt.tsx` | `apt02`, `apt.rules` | In progress (50%) |
| [APT-03](#f-apt-03) Public booking page and the customer's own link | `apt_booking` | `GET /api/apt-pub/p/:key`, `GET /api/apt-pub/p/:key/days`, `GET /api/apt-pub/p/:key/slots`, `POST /api/apt-pub/p/:key/book`, `GET /api/apt-pub/b/:token`, `POST /api/apt-pub/b/:token/move`, `POST /api/apt-pub/b/:token/cancel` | `web/src/screens/apt.tsx` | `apt03` | In progress (50%) |
| [APT-04](#f-apt-04) WhatsApp and e-mail confirmations and reminders | `apt_notice` | `POST /api/apt/bookings/:id/notify` | `web/src/screens/apt.tsx` | `apt04` | In progress (50%) |
| [APT-05](#f-apt-05) Pay while booking, receipt and GST invoice | `apt_webhook`, `apt_booking` | `POST /api/apt-pub/b/:token/pay`, `POST /api/apt-pub/gateway/:hook`, `POST /api/apt/bookings/:id/post-receipt`, `POST /api/apt/bookings/:id/invoice` | `web/src/screens/apt.tsx` | `apt03`, `apt06.desk` | In progress (50%) |
| [APT-06](#f-apt-06) Front desk, calendar and reports | `apt_booking` | `GET /api/apt/dashboard`, `GET /api/apt/bookings`, `POST /api/apt/bookings`, `POST /api/apt/bookings/:id/move`, `POST /api/apt/bookings/:id/status`, `GET /api/apt/reports` | `web/src/screens/apt.tsx` | `apt06.desk`, `apt06.reports` | In progress (50%) |

<a id="t-5"></a>

# 5 Tenders

<a id="t-5-1"></a>

## 5.1 Government tenders

Sellable module: **Government Tenders (GeM)** (`tenders`; API `/api/tenders`).

Migrations: `1250_tenders.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [GEM-01](#f-gem-01) Tender profile and settings | `gt_settings` | `GET /api/tenders/settings`, `PUT /api/tenders/settings`, `GET /api/tenders/lists` | `web/src/screens/tenders.tsx` | `gem02` | In progress (75%) |
| [GEM-02](#f-gem-02) Tender finder, paste import and watch-lists | `gt_tender`, `gt_watch` | `GET /api/tenders`, `POST /api/tenders`, `PUT /api/tenders/:id`, `DELETE /api/tenders/:id`, `POST /api/tenders/import`, `POST /api/tenders/rescore`, `GET /api/tenders/watch`, `POST /api/tenders/watch`, `PUT /api/tenders/watch/:id`, `DELETE /api/tenders/watch/:id` | `web/src/screens/tenders.tsx` | `gem02` | In progress (75%) |
| [GEM-03](#f-gem-03) Bid register: stages, dates, corrigenda, tasks, go/no-go | `gt_tender`, `gt_corrigendum`, `gt_task` | `GET /api/tenders/:id`, `POST /api/tenders/:id/stage`, `POST /api/tenders/:id/corrigenda`, `POST /api/tenders/:id/tasks`, `PUT /api/tenders/tasks/:task`, `PUT /api/tenders/:id/go` | `web/src/screens/tenders.tsx` | `gem03` | In progress (75%) |
| [GEM-04](#f-gem-04) Bid preparation: checklist, eligibility, price build-up | `gt_check`, `gt_doc` | `PUT /api/tenders/:id/checklist`, `POST /api/tenders/:id/checklist/standard`, `PUT /api/tenders/:id/price` | `web/src/screens/tenders.tsx` | `gem03` | In progress (75%) |
| [GEM-05](#f-gem-05) EMD and bid security | `gt_security` | `GET /api/tenders/security`, `POST /api/tenders/security`, `POST /api/tenders/security/:id/close` | `web/src/screens/tenders.tsx` | `gem05` | In progress (75%) |
| [GEM-06](#f-gem-06) Results, reverse auction and competitors | `gt_bidder`, `gt_competitor`, `gt_ra_round` | `PUT /api/tenders/:id/results`, `POST /api/tenders/:id/ra`, `POST /api/tenders/:id/outcome`, `GET /api/tenders/competitors`, `POST /api/tenders/competitors`, `PUT /api/tenders/competitors/:id` | `web/src/screens/tenders.tsx` | `gem05` | In progress (75%) |
| [GEM-07](#f-gem-07) GeM orders, LOAs and work orders | `gt_order`, `gt_order_line`, `gt_consignee` | `GET /api/tenders/orders`, `GET /api/tenders/orders/:id`, `POST /api/tenders/orders`, `POST /api/tenders/orders/:id/consignees`, `POST /api/tenders/orders/:id/status`, `POST /api/tenders/orders/:id/sales-order`, `GET /api/tenders/orders/:id/invoices` | `web/src/screens/tenders.tsx` | `gem07` | In progress (75%) |
| [GEM-08](#f-gem-08) Performance security (PBG, ePBG) | `gt_security` | `GET /api/tenders/security`, `POST /api/tenders/security`, `POST /api/tenders/security/:id/close` | `web/src/screens/tenders.tsx` | `gem07` | In progress (75%) |
| [GEM-09](#f-gem-09) CRAC and government payments | `gt_delivery` | `GET /api/tenders/payments`, `POST /api/tenders/deliveries`, `PUT /api/tenders/deliveries/:id`, `POST /api/tenders/deliveries/:id/payment`, `DELETE /api/tenders/deliveries/:id/payment` | `web/src/screens/tenders.tsx` | `gem07` | In progress (75%) |
| [GEM-10](#f-gem-10) Bid document library, dashboard, reports and alerts | `gt_doc` | `GET /api/tenders/docs`, `POST /api/tenders/docs`, `PUT /api/tenders/docs/:id`, `DELETE /api/tenders/docs/:id`, `GET /api/tenders/docs/:id/file`, `GET /api/tenders/dashboard`, `GET /api/tenders/reports`, `GET /api/tenders/alerts` | `web/src/screens/tenders.tsx` | `gem10` | In progress (75%) |

<a id="t-6"></a>

# 6 Purchase

<a id="t-6-1"></a>

## 6.1 Purchase

Sellable modules: **Accounting Core** (`core`) · **Tax Compliance** (`compliance`; API `/api/msme`, `/api/compliance`, `/api/radar`, `/api/gst/notices`, `/api/gst/notice-ai`) · **Sales and Billing** (`sales`; API `/api/recurring`, `/api/price-lists`, `/api/schemes`, `/api/margin`) · **Purchase** (`purchase`; API `/api/landed-costs`, `/api/bills-of-entry`, `/api/suppliers/scores`) · **Vendor Management** (`vendors`; API `/api/vms`, `/api/vendors`, `/api/vendor-acks`, `/api/vendor-asns`, `/api/vendor-changes`, `/api/vendor-confirmations`, `/api/vendor-logins`, `/api/vendor-portal`, `/api/vendor-queries`; needs purchase).

Migrations: `003_accounting.sql`, `019_stock.sql`, `020_orders.sql`, `030_landed_cost.sql`, `067_bill_of_entry.sql`, `084_portal.sql`, `098_vendor_portal.sql`, `402_msme_tracker.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [PUR-01](#f-pur-01) Purchase requests and orders with approvals | `trade_doc` | `POST /api/orders`, `POST /api/orders/:id/approve`, `POST /api/orders/:id/close` | `web/src/screens/orders.tsx` | `ord.purchase` | In progress (75%) |
| [PUR-02](#f-pur-02) Goods receipt note (GRN) | `stock_move`, `trade_doc_line` | `POST /api/orders`, `POST /api/invoices` | `web/src/screens/invoice.tsx`, `web/src/screens/orders.tsx` | `ord.purchase` | In progress (75%) |
| [PUR-03](#f-pur-03) Purchase invoices and bills | `voucher_item` | `POST /api/invoices` | `web/src/screens/invoice.tsx` | `inv.purchase` (1 pass) | Built |
| [PUR-04](#f-pur-04) Landed cost | `landed_cost`, `landed_cost_line`, `stock_move` | `GET /api/landed-costs`, `GET /api/landed-costs/bills`, `GET /api/landed-costs/sources`, `POST /api/landed-costs`, `POST /api/landed-costs/:id/cancel`, `POST /api/invoices` | `web/src/screens/invoice.tsx`, `web/src/screens/landed.tsx` | `pur.landed`, `bill.charges` | In progress (75%) |
| [PUR-05](#f-pur-05) Import bill of entry | `bill_of_entry` | `GET /api/bills-of-entry`, `GET /api/bills-of-entry/purchases`, `POST /api/bills-of-entry/preview`, `POST /api/bills-of-entry`, `POST /api/bills-of-entry/:id/cancel` | `web/src/screens/billofentry.tsx` | `billofentry` | In progress (75%) |
| [PUR-06](#f-pur-06) MSME 45-day payment tracking | `ledger` | `GET /api/reports/outstanding` | `web/src/screens/ageing.tsx`, `web/src/screens/interest.tsx`, `web/src/screens/ledgers.tsx` | `acc.ageing`, `interest` | In progress (75%) |
| [PUR-07](#f-pur-07) Vendor portal | `portal_link`, `vendor_upload` | `GET /api/portal/s/:token`, `POST /api/portal/s/:token/bill`, `POST /api/portal/s/:token/doc`, `GET /api/vendors/uploads`, `POST /api/vendors/uploads/:id/:act` | `web/src/screens/vendors.tsx` | `vendor.portal`, `vendor.bill` | In progress (75%) |
| [PUR-08](#f-pur-08) Vendor management | `vendor_doc`, `vendor_profile` | `GET /api/vendors`, `GET /api/vendors/:id`, `PUT /api/vendors/:id`, `POST /api/vendors/:id/docs` | `web/src/screens/vendors.tsx` | `vendor.manage` | In progress (75%) |
| [PUR-21](#f-pur-21) MSME 45-day tracker with alerts and 43B(h) disallowance | `msme_reminder`, `msme_form1_reason` | `GET /api/msme/tracker`, `GET /api/msme/disallowance`, `GET /api/msme/form1`, `PUT /api/msme/form1/reason`, `POST /api/msme/suppliers/:id/checked`, `POST /api/msme/remind` | `web/src/screens/msme.tsx` | `msme.` | In progress (75%) |

<a id="t-6-2"></a>

## 6.2 Sourcing

Sellable module: **Sourcing** (`sourcing`; API `/api/sourcing`; needs purchase).

Migrations: `158_sourcing.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [SRC-01](#f-src-01) Requests for quotation | `rfq`, `rfq_vendor` | `GET /api/sourcing/rfqs`, `POST /api/sourcing/rfqs`, `POST /api/sourcing/rfqs/:id/vendors`, `GET /api/portal/rfq/:token`, `POST /api/portal/rfq/:token` | `web/src/screens/sourcing.tsx` | `src` | In progress (75%) |
| [SRC-02](#f-src-02) Quote comparison | `rfq` | `GET /api/sourcing/rfqs/:id`, `PUT /api/sourcing/rfqs/:id/vendors/:vid/quote`, `POST /api/sourcing/rfqs/:id/award` | `web/src/screens/sourcing.tsx` | `src` | In progress (75%) |
| [SRC-03](#f-src-03) Rate contracts and vendor contracts | `rate_contract`, `vendor_contract` | `GET /api/sourcing/contracts`, `POST /api/sourcing/contracts`, `POST /api/sourcing/contracts/:id/order`, `GET /api/sourcing/leakage`, `POST /api/sourcing/vendor-contracts`, `POST /api/sourcing/vendor-contracts/:id/renew` | `web/src/screens/sourcing.tsx` | `src` | In progress (75%) |

<a id="t-7"></a>

# 7 Vendors

<a id="t-7-1"></a>

## 7.1 Vendor portal

Sellable module: **Vendor Management** (`vendors`; API `/api/vms`, `/api/vendors`, `/api/vendor-acks`, `/api/vendor-asns`, `/api/vendor-changes`, `/api/vendor-confirmations`, `/api/vendor-logins`, `/api/vendor-portal`, `/api/vendor-queries`; needs purchase).

Migrations: `168_vendor_logins.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [VPT-01](#f-vpt-01) Supplier logins | `vendor_login`, `vendor_session` | `POST /api/vp/login`, `POST /api/vp/logout`, `GET /api/vp/me`, `GET /api/vp/invite/:token`, `POST /api/vp/invite/:token`, `GET /api/vp/users`, `POST /api/vp/users`, `DELETE /api/vp/users/:id`, `GET /api/vendor-logins`, `POST /api/vendor-logins`, `POST /api/vendor-logins/:id/:act` | `web/src/screens/vendorportal.tsx` | `vpt` | In progress (75%) |
| [VPT-02](#f-vpt-02) Order acceptance and dispatch notices | `po_ack`, `vendor_asn` | `GET /api/vp/orders`, `POST /api/vp/orders/:id/ack`, `POST /api/vp/asn`, `POST /api/vp/asn/:id/cancel`, `GET /api/vendor-acks`, `GET /api/vendor-asns`, `POST /api/vendor-asns/:id/receive` | `web/src/screens/vendorportal.tsx` | `vpt` | In progress (75%) |
| [VPT-03](#f-vpt-03) Bills, payments and balance confirmation | `vendor_balance_conf` | `GET /api/vp/home`, `GET /api/vp/bills`, `POST /api/vp/bills`, `GET /api/vp/payments`, `GET /api/vp/statement`, `GET /api/vp/confirmations`, `POST /api/vp/confirmations/:id`, `GET /api/vendor-confirmations`, `POST /api/vendor-confirmations` | `web/src/screens/vendorportal.tsx` | `vpt` | In progress (75%) |
| [VPT-04](#f-vpt-04) Queries and change requests | `vendor_query`, `vendor_change` | `GET /api/vp/queries`, `POST /api/vp/queries`, `POST /api/vp/queries/:id/reply`, `GET /api/vp/changes`, `POST /api/vp/changes`, `GET /api/vendor-queries`, `POST /api/vendor-queries/:id/reply`, `GET /api/vendor-changes`, `POST /api/vendor-changes/:id/:act`, `GET /api/vendor-portal/summary` | `web/src/screens/vendorportal.tsx` | `vpt` | In progress (75%) |

<a id="t-7-2"></a>

## 7.2 Vendor management

Sellable module: **Vendor Management** (`vendors`; API `/api/vms`, `/api/vendors`, `/api/vendor-acks`, `/api/vendor-asns`, `/api/vendor-changes`, `/api/vendor-confirmations`, `/api/vendor-logins`, `/api/vendor-portal`, `/api/vendor-queries`; needs purchase).

Migrations: `450_supplier_onboarding.sql`, `451_supplier_compliance.sql`, `452_supplier_invoices.sql`, `453_three_way_match.sql`, `454_tenders.sql`, `455_eauctions.sql`, `456_payment_runs.sql`, `457_early_payment.sql`, `458_supplier_performance.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [VMS-01](#f-vms-01) Supplier registration and onboarding | `vms_setting`, `supplier_reg_link`, `supplier_application`, `supplier_application_doc` | `GET /api/vms/settings`, `PUT /api/vms/settings`, `GET /api/vms/reg-links`, `POST /api/vms/reg-links`, `POST /api/vms/reg-links/:id/revoke`, `GET /api/portal/supplier-reg/:token`, `POST /api/portal/supplier-reg/:token`, `GET /api/portal/supplier-app/:token`, `PUT /api/portal/supplier-app/:token`, `GET /api/vms/applications`, `GET /api/vms/applications/:id`, `POST /api/vms/applications/:id/approve`, `POST /api/vms/applications/:id/return`, `POST /api/vms/applications/:id/reject` | `web/src/screens/vms.tsx` | `vms01` | In progress (75%) |
| [VMS-02](#f-vms-02) Supplier compliance and risk | `supplier_category`, `vms_kyc_review`, `vms_doc_request`, `vms_supplier_risk` | `GET /api/vms/compliance`, `GET /api/vms/compliance/:id`, `PUT /api/vms/compliance/:id/categories`, `POST /api/vms/compliance/:id/gstin-status`, `POST /api/vms/compliance/:id/rating`, `POST /api/vms/compliance/:id/review`, `POST /api/vms/compliance/:id/doc-request`, `POST /api/vms/doc-requests/:id/cancel`, `POST /api/vms/docs/:id/verify`, `GET /api/vms/avl`, `GET /api/vp/doc-requests`, `POST /api/vp/doc-requests/:id` | `web/src/screens/vms.tsx` | `vms02` | In progress (75%) |
| [VMS-03](#f-vms-03) Supplier invoice integration | `vms_invoice` | `GET /api/vp/invoiceable`, `GET /api/vp/invoices`, `POST /api/vp/invoices`, `GET /api/vms/invoices`, `GET /api/vms/invoices/:id`, `GET /api/vms/invoices/:id/file`, `POST /api/vms/invoices/read`, `POST /api/vms/invoices/import`, `POST /api/vms/invoices/:id/reject`, `POST /api/vms/invoices/:id/book` | `web/src/screens/vms.tsx`, `web/src/screens/vendorportal.tsx` | `vms03` | In progress (75%) |
| [VMS-04](#f-vms-04) Three-way match and payment hold | `vms_match_setting`, `vms_bill_match`, `vms_payment_hold` | `GET /api/vms/match/settings`, `PUT /api/vms/match/settings`, `GET /api/vms/match`, `GET /api/vms/match/:id`, `GET /api/vms/holds`, `POST /api/vms/holds`, `POST /api/vms/holds/:id/release` | `web/src/screens/vms.tsx` | `vms04` | In progress (75%) |
| [VMS-05](#f-vms-05) Tenders | `vms_tender`, `vms_tender_bidder`, `vms_tender_query`, `vms_tender_notice` | `GET /api/vms/tenders`, `POST /api/vms/tenders`, `GET /api/vms/tenders/:id`, `PUT /api/vms/tenders/:id`, `POST /api/vms/tenders/:id/publish`, `POST /api/vms/tenders/:id/notice`, `POST /api/vms/tenders/:id/open`, `POST /api/vms/tenders/:id/bidders/:bid/evaluate`, `POST /api/vms/tenders/:id/bidders/:bid/emd`, `POST /api/vms/tenders/:id/award`, `GET /api/vp/tenders`, `GET /api/vp/tenders/:id`, `POST /api/vp/tenders/:id/bid`, `POST /api/vp/tenders/:id/query` | `web/src/screens/vms.tsx`, `web/src/screens/vendorportal.tsx` | `vms05` | In progress (75%) |
| [VMS-06](#f-vms-06) Reverse e-auctions | `vms_auction`, `vms_auction_bidder`, `vms_auction_bid` | `GET /api/vms/auctions`, `POST /api/vms/auctions`, `GET /api/vms/auctions/:id`, `POST /api/vms/auctions/:id/bidders`, `POST /api/vms/auctions/:id/publish`, `POST /api/vms/auctions/:id/award`, `POST /api/vms/auctions/:id/cancel`, `GET /api/vp/auctions`, `GET /api/vp/auctions/:id`, `POST /api/vp/auctions/:id/bid` | `web/src/screens/vms.tsx`, `web/src/screens/vendorportal.tsx` | `vms06` | In progress (75%) |
| [VMS-07](#f-vms-07) Payment runs | `vms_pay_run`, `vms_pay_run_line` | `POST /api/vms/pay-runs/propose`, `GET /api/vms/pay-runs`, `POST /api/vms/pay-runs`, `GET /api/vms/pay-runs/:id`, `PUT /api/vms/pay-runs/:id/lines/:line`, `POST /api/vms/pay-runs/:id/approve`, `POST /api/vms/pay-runs/:id/cancel`, `GET /api/vp/scheduled-payments` | `web/src/screens/vms.tsx`, `web/src/screens/vendorportal.tsx` | `vms07` | In progress (75%) |
| [VMS-08](#f-vms-08) Early-payment discounts | `vms_epd_setting`, `vms_epd_request` | `GET /api/vms/early-pay/settings`, `PUT /api/vms/early-pay/settings`, `GET /api/vms/early-pay`, `POST /api/vms/early-pay/:id/approve`, `POST /api/vms/early-pay/:id/decline`, `GET /api/vp/early-pay`, `POST /api/vp/early-pay`, `POST /api/vp/early-pay/:id/cancel` | `web/src/screens/vms.tsx`, `web/src/screens/vendorportal.tsx` | `vms08` | In progress (75%) |
| [VMS-09](#f-vms-09) Supplier performance | `vms_scar`, `vms_announcement`, `vms_announcement_read` | `GET /api/vms/performance`, `GET /api/vms/performance/:ledger`, `GET /api/vms/scars`, `POST /api/vms/scars`, `POST /api/vms/scars/:id/close`, `POST /api/vms/scars/:id/reopen`, `GET /api/vms/announcements`, `POST /api/vms/announcements`, `POST /api/vms/announcements/:id/end`, `GET /api/vp/performance`, `POST /api/vp/scars/:id/respond`, `GET /api/vp/announcements`, `POST /api/vp/announcements/:id/read` | `web/src/screens/vms.tsx`, `web/src/screens/vendorportal.tsx` | `vms09` | In progress (75%) |
| [VMS-10](#f-vms-10) Payables dashboard | `vms_payment_hold`, `supplier_category` | `GET /api/vms/dashboard` | `web/src/screens/vms.tsx` | `vms10` | In progress (75%) |

<a id="t-8"></a>

# 8 Helpdesk

<a id="t-8-1"></a>

## 8.1 Helpdesk

Sellable module: **Helpdesk** (`helpdesk`; API `/api/hd`, `/api/hd-portal`).

Migrations: `072_projects.sql`, `850_helpdesk.sql`, `851_helpdesk_portal_kb.sql`, `853_helpdesk_plans.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [HDK-01](#f-hdk-01) Helpdesk tickets and inbox | `hd_ticket`, `hd_message`, `hd_team`, `hd_team_member` | `GET /api/hd/tickets`, `GET /api/hd/tickets/:id`, `POST /api/hd/tickets`, `PUT /api/hd/tickets/:id`, `POST /api/hd/tickets/:id/reply`, `POST /api/hd/tickets/:id/note`, `POST /api/hd/tickets/:id/customer`, `POST /api/hd/tickets/:id/status`, `POST /api/hd/tickets/:id/merge`, `POST /api/hd/tickets/:id/field-service`, `GET /api/hd/summary`, `GET /api/hd/agents` | `web/src/screens/helpdesk.tsx` | `hdk01` | In progress (75%) |
| [HDK-02](#f-hdk-02) SLA policies and working hours | `hd_setting`, `hd_holiday`, `hd_sla` | `GET /api/hd/settings`, `PUT /api/hd/settings`, `POST /api/hd/holidays`, `DELETE /api/hd/holidays/:day`, `GET /api/hd/slas`, `POST /api/hd/slas`, `PUT /api/hd/slas/:id`, `POST /api/hd/sweep` | `web/src/screens/helpdesk.tsx` | `hdk02` | In progress (75%) |
| [HDK-03](#f-hdk-03) Assignment, rules and canned replies | `hd_rule`, `hd_canned` | `GET /api/hd/teams`, `POST /api/hd/teams`, `PUT /api/hd/teams/:id`, `GET /api/hd/rules`, `POST /api/hd/rules`, `PUT /api/hd/rules/:id`, `DELETE /api/hd/rules/:id`, `GET /api/hd/canned`, `POST /api/hd/canned`, `PUT /api/hd/canned/:id`, `DELETE /api/hd/canned/:id`, `GET /api/hd/canned/:id/fill` | `web/src/screens/helpdesk.tsx` | `hdk03` | In progress (75%) |
| [HDK-04](#f-hdk-04) Help centre, customer ticket portal and channels | `hd_contact_link`, `hd_inbound`, `hd_outbound` | `GET /api/hd/portal`, `PUT /api/hd/portal`, `POST /api/hd/portal/help-link`, `POST /api/hd/portal/intake-key`, `POST /api/hd/contact-links`, `POST /api/hd/contact-links/:id/revoke`, `POST /api/hd-portal/inbound/:key`, `GET /api/hd-portal/p/:key`, `POST /api/hd-portal/p/:key/tickets`, `GET /api/hd-portal/me/:token`, `GET /api/hd-portal/me/:token/tickets/:id`, `POST /api/hd-portal/me/:token/tickets`, `POST /api/hd-portal/me/:token/tickets/:id/reply`, `POST /api/hd-portal/me/:token/tickets/:id/solved` | `web/src/screens/helpdesk.tsx`, `web/src/screens/helpcentre.tsx` | `hdk04` | In progress (75%) |
| [HDK-05](#f-hdk-05) Knowledge base | `hd_kb_category`, `hd_kb_article` | `GET /api/hd/kb/categories`, `POST /api/hd/kb/categories`, `PUT /api/hd/kb/categories/:id`, `DELETE /api/hd/kb/categories/:id`, `GET /api/hd/kb/articles`, `POST /api/hd/kb/articles`, `PUT /api/hd/kb/articles/:id`, `DELETE /api/hd/kb/articles/:id`, `GET /api/hd/kb/suggest`, `GET /api/hd-portal/p/:key/kb`, `GET /api/hd-portal/p/:key/kb/:id`, `POST /api/hd-portal/p/:key/kb/:id/vote` | `web/src/screens/helpdesk.tsx`, `web/src/screens/helpcentre.tsx` | `hdk05` | In progress (75%) |
| [HDK-06](#f-hdk-06) Satisfaction ratings and helpdesk reports | `hd_ticket`, `hd_setting` | `GET /api/hd/reports`, `POST /api/hd/tickets/:id/rating-link`, `GET /api/hd-portal/rate/:token`, `POST /api/hd-portal/rate/:token`, `POST /api/hd-portal/me/:token/tickets/:id/rate` | `web/src/screens/helpdesk.tsx`, `web/src/screens/helpcentre.tsx` | `hdk06` | In progress (75%) |
| [HDK-07](#f-hdk-07) Support plans and billing of ticket time | `hd_plan`, `hd_plan_bill`, `timesheet` | `GET /api/hd/plans`, `POST /api/hd/plans`, `PUT /api/hd/plans/:id`, `GET /api/hd/plans/:id`, `GET /api/hd/tickets/:id/time`, `POST /api/hd/tickets/:id/time`, `DELETE /api/hd/time/:id`, `GET /api/hd/billing`, `PUT /api/hd/billing/settings`, `POST /api/hd/billing/invoice` | `web/src/screens/helpdesk.tsx` | `hdk07` | In progress (75%) |

<a id="t-8-2"></a>

## 8.2 Timesheets

Migrations: `072_projects.sql`, `854_timesheets.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [TSH-01](#f-tsh-01) Weekly timesheet and timers | `tsx_setting`, `tsx_timer`, `timesheet` | `GET /api/tsx/week`, `PUT /api/tsx/week`, `POST /api/tsx/timer/start`, `POST /api/tsx/timer/stop`, `DELETE /api/tsx/timer` | `web/src/screens/timegrid.tsx` | `tsh01` | In progress (75%) |
| [TSH-02](#f-tsh-02) Submit and approve timesheet weeks | `tsx_week` | `POST /api/tsx/week/submit`, `GET /api/tsx/approvals`, `POST /api/tsx/approvals/:id/approve`, `POST /api/tsx/approvals/:id/reject`, `GET /api/tsx/settings`, `PUT /api/tsx/settings` | `web/src/screens/timegrid.tsx` | `tsh02` | In progress (75%) |
| [TSH-03](#f-tsh-03) Utilisation | `timesheet` | `GET /api/tsx/utilisation` | `web/src/screens/timegrid.tsx` | `tsh03` | In progress (75%) |

<a id="t-9"></a>

# 9 Marketing

<a id="t-9-1"></a>

## 9.1 Marketing

Sellable module: **Marketing** (`marketing`; API `/api/mkt`).

Migrations: `600_marketing_audience.sql`, `601_marketing_campaigns.sql`, `602_marketing_surveys_forms.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [MKT-01](#f-mkt-01) Marketing audience: contacts, lists and segments | `mkt_contact`, `mkt_list`, `mkt_list_member` | `GET /api/mkt/summary`, `GET /api/mkt/contacts`, `GET /api/mkt/contacts/:id`, `POST /api/mkt/contacts`, `PUT /api/mkt/contacts/:id`, `POST /api/mkt/contacts/import`, `POST /api/mkt/contacts/sync`, `POST /api/mkt/contacts/tag`, `GET /api/mkt/tags`, `GET /api/mkt/lists`, `POST /api/mkt/lists`, `PUT /api/mkt/lists/:id`, `DELETE /api/mkt/lists/:id`, `GET /api/mkt/lists/:id/members`, `POST /api/mkt/lists/:id/members`, `POST /api/mkt/segments/preview` | `web/src/screens/marketing.tsx` | `mkt01` | In progress (75%) |
| [MKT-02](#f-mkt-02) Consent and compliance | `mkt_setting`, `mkt_consent_log`, `mkt_suppression` | `GET /api/mkt/settings`, `PUT /api/mkt/settings`, `POST /api/mkt/contacts/:id/consent`, `GET /api/mkt/contacts/:id/export`, `POST /api/mkt/contacts/:id/erase`, `GET /api/mkt/suppression`, `POST /api/mkt/suppression`, `DELETE /api/mkt/suppression`, `GET /api/mkt-pub/unsub/:token`, `POST /api/mkt-pub/unsub/:token` | `web/src/screens/marketing.tsx` | `mkt02` | In progress (75%) |
| [MKT-03](#f-mkt-03) Message templates | `mkt_template` | `GET /api/mkt/templates`, `GET /api/mkt/templates/:id`, `POST /api/mkt/templates`, `PUT /api/mkt/templates/:id`, `POST /api/mkt/templates/:id/archive`, `POST /api/mkt/templates/preview` | `web/src/screens/marketing.tsx` | `mkt03` | In progress (75%) |
| [MKT-04](#f-mkt-04) Sending services | `mkt_provider`, `mkt_message` | `GET /api/mkt/providers`, `POST /api/mkt/providers`, `PUT /api/mkt/providers/:id`, `DELETE /api/mkt/providers/:id`, `POST /api/mkt/providers/:id/check`, `POST /api/mkt/test-send`, `GET /api/mkt/messages`, `GET /api/mkt-pub/hook/:token`, `POST /api/mkt-pub/hook/:token` | `web/src/screens/marketing.tsx` | `mkt04` | In progress (75%) |
| [MKT-05](#f-mkt-05) Campaigns | `mkt_campaign` | `GET /api/mkt/campaigns`, `POST /api/mkt/campaigns` | `web/src/screens/marketing.tsx` | `mkt05` | In progress (75%) |
| [MKT-06](#f-mkt-06) Tracking and attribution | `mkt_click` | `GET /api/mkt/campaigns/:id/report` | `web/src/screens/marketing.tsx` | `mkt06` | In progress (75%) |
| [MKT-07](#f-mkt-07) Automation journeys | `mkt_journey`, `mkt_journey_run` | `GET /api/mkt/journeys`, `POST /api/mkt/journeys` | `web/src/screens/marketing.tsx` | `mkt07` | In progress (75%) |
| [MKT-08](#f-mkt-08) Surveys and NPS | `mkt_survey`, `mkt_survey_answer` | `GET /api/mkt/surveys`, `POST /api/mkt/surveys` | `web/src/screens/marketing.tsx` | `mkt08` | In progress (75%) |
| [MKT-09](#f-mkt-09) Sign-up forms | `mkt_form` | `GET /api/mkt/forms`, `POST /api/mkt/forms` | `web/src/screens/marketing.tsx` | `mkt09` | In progress (75%) |
| [MKT-10](#f-mkt-10) Marketing dashboard | — | `GET /api/mkt/dashboard` | `web/src/screens/marketing.tsx` | `mkt10` | In progress (55%) |

<a id="t-10"></a>

# 10 WhatsApp

<a id="t-10-1"></a>

## 10.1 WhatsApp

Sellable module: **WhatsApp Business** (`whatsapp`; API `/api/wa`).

Migrations: `1200_whatsapp.sql`, `600_marketing_audience.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [WA-01](#f-wa-01) WhatsApp setup and numbers | `wa_setting`, `wa_number` | `GET /api/wa/numbers`, `POST /api/wa/numbers`, `PUT /api/wa/settings` | `web/src/screens/whatsapp.tsx` | `wa01` | In progress (75%) |
| [WA-02](#f-wa-02) WhatsApp templates with approval status | `wa_purpose`, `mkt_template` | `GET /api/wa/templates`, `POST /api/wa/templates/:id/submit` | `web/src/screens/whatsapp.tsx` | `wa02` | In progress (75%) |
| [WA-03](#f-wa-03) WhatsApp opt-in and opt-out | `mkt_consent_log` | `GET /api/wa/contacts`, `PUT /api/wa/contacts/:id/consent` | `web/src/screens/whatsapp.tsx` | `wa03` | In progress (55%) |
| [WA-04](#f-wa-04) One WhatsApp service for every module | `wa_message`, `wa_otp` | `POST /api/wa/send/invoice/:id`, `POST /api/wa/send/reminder/:ledger`, `POST /api/wa/otp/send` | `web/src/screens/whatsapp.tsx` | `wa04` | In progress (75%) |
| [WA-05](#f-wa-05) Two-way team inbox | `wa_conversation`, `wa_quick_reply` | `GET /api/wa/conversations`, `POST /api/wa/conversations/:id/reply` | `web/src/screens/whatsapp.tsx` | `wa05` | In progress (75%) |
| [WA-06](#f-wa-06) Helpdesk and CRM routing | `wa_message` | `POST /api/wa-pub/hook/:token`, `POST /api/wa/conversations/:id/ticket` | `web/src/screens/whatsapp.tsx` | `wa06` | In progress (75%) |
| [WA-07](#f-wa-07) Chat orders and payment links | `wa_catalog`, `wa_order`, `wa_pay_link` | `GET /api/wa/orders`, `POST /api/wa/pay-links`, `GET /api/wa-pub/pay/:token` | `web/src/screens/whatsapp.tsx` | `wa07` | In progress (75%) |
| [WA-08](#f-wa-08) Cost per conversation | `wa_message` | `GET /api/wa/costs` | `web/src/screens/whatsapp.tsx` | `wa08` | In progress (75%) |
| [WA-09](#f-wa-09) Auto-replies and bot | `wa_auto_rule` | `GET /api/wa/rules`, `POST /api/wa/rules` | `web/src/screens/whatsapp.tsx` | `wa09` | In progress (75%) |
| [WA-10](#f-wa-10) WhatsApp dashboard and message log | `wa_message` | `GET /api/wa/dashboard`, `GET /api/wa/messages` | `web/src/screens/whatsapp.tsx` | `wa10` | In progress (75%) |

<a id="t-11"></a>

# 11 Rental

<a id="t-11-1"></a>

## 11.1 Equipment rental

Sellable module: **Equipment Rental** (`rental`; API `/api/rent`).

Migrations: `700_rental.sql`, `703_rental_requests.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [RNT-01](#f-rnt-01) Rental items, units and rates | `rent_setting`, `rent_item`, `rent_rate`, `rent_unit` | `GET /api/rent/settings`, `PUT /api/rent/settings`, `GET /api/rent/lookups`, `GET /api/rent/items`, `GET /api/rent/items/:id`, `POST /api/rent/items`, `PUT /api/rent/items/:id`, `PUT /api/rent/items/:id/contract`, `GET /api/rent/price`, `GET /api/rent/units`, `POST /api/rent/units`, `PUT /api/rent/units/:id`, `POST /api/rent/units/:id/status` | `web/src/screens/rental.tsx` | `rnt01` | In progress (75%) |
| [RNT-02](#f-rnt-02) Quotes, bookings and availability | `rent_booking`, `rent_booking_line` | `GET /api/rent/availability`, `POST /api/rent/check`, `GET /api/rent/bookings`, `GET /api/rent/bookings/:id`, `POST /api/rent/bookings`, `PUT /api/rent/bookings/:id`, `POST /api/rent/bookings/:id/hold`, `POST /api/rent/bookings/:id/confirm`, `POST /api/rent/bookings/:id/extend`, `POST /api/rent/bookings/:id/cancel` | `web/src/screens/rental.tsx` | `rnt02` | In progress (75%) |
| [RNT-03](#f-rnt-03) Deliveries to site | `rent_move`, `rent_move_line` | `GET /api/rent/to-deliver`, `GET /api/rent/bookings/:id/on-hire`, `POST /api/rent/bookings/:id/deliver`, `GET /api/rent/moves`, `GET /api/rent/moves/:id` | `web/src/screens/rental.tsx` | `rnt03` | In progress (75%) |
| [RNT-04](#f-rnt-04) Returns and inspection | `rent_move`, `rent_move_line` | `POST /api/rent/bookings/:id/return`, `POST /api/rent/bookings/:id/swap` | `web/src/screens/rental.tsx` | `rnt04` | In progress (75%) |
| [RNT-05](#f-rnt-05) Security deposits | `rent_deposit` | `GET /api/rent/deposits`, `GET /api/rent/bookings/:id/deposit`, `POST /api/rent/bookings/:id/deposit` | `web/src/screens/rental.tsx` | `rnt05` | In progress (75%) |
| [RNT-06](#f-rnt-06) Rent billing with GST | `rent_bill` | `GET /api/rent/bookings/:id/bill-preview`, `POST /api/rent/bookings/:id/bill`, `POST /api/rent/bill-run`, `GET /api/rent/bills`, `GET /api/rent/to-bill` | `web/src/screens/rental.tsx` | `rnt06` | In progress (75%) |
| [RNT-07](#f-rnt-07) Rental dashboard and reports | `rent_move`, `rent_move_line`, `rent_unit`, `rent_bill` | `GET /api/rent/dashboard`, `GET /api/rent/on-rent`, `GET /api/rent/utilisation` | `web/src/screens/rental.tsx` | `rnt07` | In progress (75%) |
| [RNT-08](#f-rnt-08) Customer self-service and phone | `rent_request` | `GET /api/rent-pub/p/:key`, `POST /api/rent-pub/p/:key/check`, `POST /api/rent-pub/p/:key/request`, `GET /api/rent-pub/v/:token`, `POST /api/rent-pub/v/:token/request`, `GET /api/rent/requests`, `POST /api/rent/requests/:id/quote`, `POST /api/rent/page` | `web/src/screens/rental.tsx` | `rnt08` | In progress (75%) |

<a id="t-12"></a>

# 12 eCommerce

<a id="t-12-1"></a>

## 12.1 eCommerce sync

Sellable module: **eCommerce Sync** (`ecommerce`; API `/api/ecom`).

Migrations: `1000_ecommerce.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [ECM-01](#f-ecm-01) Channels and connectors | `ecom_channel`, `ecom_sync_log` | `GET /api/ecom/lists`, `GET /api/ecom/channels`, `POST /api/ecom/channels`, `PUT /api/ecom/channels/:id`, `POST /api/ecom/channels/:id/check` | `web/src/screens/ecom.tsx` | `ecom02` | In progress (75%) |
| [ECM-02](#f-ecm-02) Listings and SKU mapping | `ecom_listing` | `GET /api/ecom/listings`, `POST /api/ecom/listings`, `PUT /api/ecom/listings/:id`, `DELETE /api/ecom/listings/:id`, `POST /api/ecom/listings/automap`, `POST /api/ecom/listings/import` | `web/src/screens/ecom.tsx` | `ecom02` | In progress (75%) |
| [ECM-03](#f-ecm-03) Channel orders to GST invoices | `ecom_order`, `ecom_order_line` | `GET /api/ecom/orders`, `GET /api/ecom/orders/:id`, `POST /api/ecom/orders/import`, `PUT /api/ecom/orders/:id/status`, `POST /api/ecom/orders/:id/post`, `POST /api/ecom/orders/post` | `web/src/screens/ecom.tsx` | `ecom03` | In progress (75%) |
| [ECM-04](#f-ecm-04) Stock to channels | `ecom_listing` | `GET /api/ecom/stock`, `POST /api/ecom/stock/push` | `web/src/screens/ecom.tsx` | `ecom04` | In progress (75%) |
| [ECM-05](#f-ecm-05) Returns and RTO | `ecom_return` | `GET /api/ecom/returns`, `POST /api/ecom/returns`, `POST /api/ecom/returns/:id/cancel`, `POST /api/ecom/returns/:id/receive`, `PUT /api/ecom/returns/:id/claim` | `web/src/screens/ecom.tsx` | `ecom05` | In progress (75%) |
| [ECM-06](#f-ecm-06) Settlements to the books | `ecom_settlement`, `ecom_settlement_line` | `GET /api/ecom/settlements`, `GET /api/ecom/settlements/:id`, `POST /api/ecom/settlements/import`, `POST /api/ecom/settlements/:id/post`, `DELETE /api/ecom/settlements/:id`, `POST /api/ecom/settlements/rematch` | `web/src/screens/ecom.tsx` | `ecom06` | In progress (75%) |
| [ECM-07](#f-ecm-07) Payment reconciliation | `ecom_settlement_line` | `GET /api/ecom/recon` | `web/src/screens/ecom.tsx` | `ecom07` | In progress (75%) |
| [ECM-08](#f-ecm-08) TCS (s.52) and TDS (s.393(1)) reconciliation | `ecom_tax_credit` | `GET /api/ecom/tax`, `POST /api/ecom/tax/credits`, `POST /api/ecom/tax/credits/import`, `PUT /api/ecom/tax/credits/:id`, `POST /api/ecom/tax/credits/:id/claim` | `web/src/screens/ecom.tsx` | `ecom08` | In progress (75%) |
| [ECM-09](#f-ecm-09) eCommerce dashboard | `ecom_order` | `GET /api/ecom/dashboard` | `web/src/screens/ecom.tsx` | `ecom09` | In progress (75%) |
| [ECM-10](#f-ecm-10) Auto-sync, sync log and alerts | `ecom_sync_log` | `GET /api/ecom/log`, `GET /api/ecom/alerts` | `web/src/screens/ecom.tsx` | `ecom09` | In progress (75%) |

<a id="t-13"></a>

# 13 Inventory

<a id="t-13-1"></a>

## 13.1 Inventory and warehouse

Sellable module: **Inventory** (`inventory`; API `/api/kits`, `/api/reorder`, `/api/season-events`, `/api/inventory`, `/api/stock/ageing`, `/api/stock/count-sheet`, `/api/stock/counts`, `/api/stock/expiry`, `/api/stock/movement`, `/api/stock/reorder`, `/api/stock/transfers`, `/api/stock/journals`).

Migrations: `004_items.sql`, `019_stock.sql`, `020_orders.sql`, `024_stock_transfer.sql`, `027_batches.sql`, `028_serials.sql`, `068_kits.sql`, `080_inventory_only.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [INV-01](#f-inv-01) HSN/SAC on items with rate history | `item_tax` | `POST /api/items`, `GET /api/items-rate/:id` | `web/src/screens/items.tsx` | `inv.gstrate` | In progress (75%) |
| [INV-02](#f-inv-02) Units and conversions | `item_unit` | `POST /api/items` | `web/src/screens/items.tsx` | `inv.items` | In progress (75%) |
| [INV-03](#f-inv-03) Multiple godowns and bins | `godown` | `POST /api/godowns` | `web/src/screens/items.tsx` | `inv.transfer` | In progress (75%) |
| [INV-04](#f-inv-04) Batch and expiry | `batch`, `stock_move` | `GET /api/stock/batches`, `GET /api/stock/expiry`, `POST /api/invoices` | `web/src/screens/invoice.tsx`, `web/src/screens/stockcount.tsx` | `inv.batch` | In progress (75%) |
| [INV-05](#f-inv-05) Serial numbers | `serial`, `serial_move` | `GET /api/serials`, `GET /api/serials/in-stock`, `POST /api/invoices` | `web/src/screens/invoice.tsx`, `web/src/screens/serials.tsx` | `inv.serial` | In progress (75%) |
| [INV-06](#f-inv-06) Barcode | `item_unit` | `GET /api/scan/:code` | `web/src/screens/invoice.tsx`, `web/src/screens/serials.tsx` | `inv.barcode` | In progress (75%) |
| [INV-07](#f-inv-07) Reorder levels and replenishment | `item` | `GET /api/stock/reorder` | `web/src/screens/items.tsx`, `web/src/screens/stockcount.tsx` | `inv.reorder` | In progress (75%) |
| [INV-08](#f-inv-08) Stock transfer | `stock_doc`, `stock_move` | `POST /api/stock/transfers`, `POST /api/stock/transfers/:id/cancel` | `web/src/screens/transfer.tsx` | `inv.transfer` | In progress (75%) |
| [INV-09](#f-inv-09) Stock valuation (FIFO, weighted average) | `stock_move` | `GET /api/stock/summary`, `GET /api/stock/item/:id` | `web/src/screens/invoice.tsx` | `inv.stock`, `inv.valuation` (2 pass) | Built |
| [INV-10](#f-inv-10) Physical stock audit | `stock_doc`, `stock_move` | `GET /api/stock/count-sheet`, `POST /api/stock/counts`, `POST /api/stock/counts/:id/cancel` | `web/src/screens/stockcount.tsx` | `inv.count` | In progress (75%) |
| [INV-11](#f-inv-11) Kits and composite items | `item_kit` | `GET /api/kits`, `PUT /api/kits/:id`, `DELETE /api/kits/:id` | `web/src/screens/kits.tsx` | `kits` | In progress (75%) |
| [INV-12](#f-inv-12) Stock journal (conversion and consumption) | `stock_doc`, `stock_move` | `GET /api/stock/journals`, `POST /api/stock/journals`, `POST /api/stock/journals/:id/cancel` | `web/src/screens/stockjournal.tsx` | `inv.journal` | In progress (75%) |
| [INV-13](#f-inv-13) Rejections and tracking numbers | `stock_move`, `trade_doc` | `POST /api/orders`, `GET /api/orders/pending`, `POST /api/orders/:id/cancel` | `web/src/screens/orders.tsx` | `inv.rejections` | In progress (75%) |
| [INV-14](#f-inv-14) Inventory-only mode | `user_godown` | `GET /api/inventory/access`, `PUT /api/inventory/access/:user` | `web/src/screens/invmode.tsx` | `invmode` | In progress (75%) |
| [INV-15](#f-inv-15) Stock ageing and movement analysis | `stock_move`, `item` | `GET /api/stock/ageing`, `GET /api/stock/movement` | `web/src/screens/stockcount.tsx` | `inv.ageing` | In progress (75%) |

<a id="t-13-2"></a>

## 13.2 Front desk

Sellable module: **Gate and Visitors** (`gate`; API `/api/visitors`).

Migrations: `083_visitors.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [DSK-01](#f-dsk-01) Visitor register and gate kiosk | `gate_entry` | `GET /api/visitors`, `POST /api/visitors`, `POST /api/visitors/out`, `POST /api/visitors/:id/in` | `web/src/screens/visitors.tsx` | `visitors` | In progress (75%) |

<a id="t-13-3"></a>

## 13.3 Logistics

Sellable module: **Logistics** (`logistics`; API `/api/logistics`).

Migrations: `161_logistics.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [LOG-01](#f-log-01) Transporters and freight | `transporter`, `freight_rate`, `freight_bill` | `GET /api/logistics/transporters`, `POST /api/logistics/transporters`, `POST /api/logistics/rates`, `PUT /api/logistics/item-weights`, `POST /api/logistics/freight-bills`, `POST /api/logistics/freight-bills/:id/:act` | `web/src/screens/logistics.tsx` | `log` | In progress (75%) |
| [LOG-02](#f-log-02) Dispatch planning | `dispatch`, `dispatch_stop`, `item_weight` | `GET /api/logistics/pending`, `POST /api/logistics/plan`, `POST /api/logistics/dispatches`, `PUT /api/logistics/dispatches/:id`, `POST /api/logistics/dispatches/:id/dispatch` | `web/src/screens/logistics.tsx` | `log` | In progress (75%) |
| [LOG-03](#f-log-03) Proof of delivery | `dispatch_stop` | `POST /api/logistics/stops/:id/pod`, `GET /api/logistics/stops/:id/photo` | `web/src/screens/logistics.tsx` | `log` | In progress (75%) |

<a id="t-13-4"></a>

## 13.4 Warehouse operations

Sellable module: **Warehouse** (`warehouse`; API `/api/warehouse`; needs inventory).

Migrations: `162_warehouse.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [WMS-01](#f-wms-01) Put-away and pick lists | `bin`, `bin_move`, `pick_list` | `GET /api/warehouse/bins`, `POST /api/warehouse/bins`, `GET /api/warehouse/putaway`, `POST /api/warehouse/putaway`, `POST /api/warehouse/move`, `POST /api/warehouse/pick-lists`, `POST /api/warehouse/pick-lists/:id/pick` | `web/src/screens/warehouse.tsx` | `wms` | In progress (75%) |
| [WMS-02](#f-wms-02) Pack and dispatch scanning | `package` | `POST /api/warehouse/pick-lists/:id/scan`, `POST /api/warehouse/pick-lists/:id/close-package`, `POST /api/warehouse/pick-lists/:id/packed`, `POST /api/warehouse/pick-lists/:id/dispatch` | `web/src/screens/warehouse.tsx` | `wms` | In progress (75%) |

<a id="t-14"></a>

# 14 Fleet

<a id="t-14-1"></a>

## 14.1 Fleet management

Sellable module: **Fleet** (`fleet`; API `/api/fleet`).

Migrations: `650_fleet.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [FLT-01](#f-flt-01) Vehicle register | `fleet_vehicle`, `fleet_odometer`, `fleet_assignment` | `GET /api/fleet/vehicles`, `GET /api/fleet/vehicles/:id`, `GET /api/fleet/lists`, `POST /api/fleet/vehicles`, `PUT /api/fleet/vehicles/:id`, `POST /api/fleet/vehicles/:id/odometer`, `POST /api/fleet/vehicles/:id/assign` | `web/src/screens/fleet.tsx` | `fleet01` | In progress (75%) |
| [FLT-02](#f-flt-02) Drivers | `fleet_driver` | `GET /api/fleet/drivers`, `POST /api/fleet/drivers`, `PUT /api/fleet/drivers/:id` | `web/src/screens/fleet.tsx` | `fleet02` | In progress (75%) |
| [FLT-03](#f-flt-03) Renewals, challans and accidents | `fleet_document`, `fleet_challan`, `fleet_incident` | `GET /api/fleet/renewals`, `GET /api/fleet/documents`, `POST /api/fleet/documents`, `GET /api/fleet/documents/:id/file`, `DELETE /api/fleet/documents/:id`, `GET /api/fleet/challans`, `POST /api/fleet/challans`, `POST /api/fleet/challans/:id/status`, `GET /api/fleet/incidents`, `POST /api/fleet/incidents`, `PUT /api/fleet/incidents/:id` | `web/src/screens/fleet.tsx` | `fleet03` | In progress (75%) |
| [FLT-04](#f-flt-04) Fuel log and mileage checks | `fleet_fuel` | `GET /api/fleet/fuel`, `POST /api/fleet/fuel`, `DELETE /api/fleet/fuel/:id`, `GET /api/fleet/fuel/:id/photo`, `GET /api/fleet/mileage`, `POST /api/fleet/fuel/import` | `web/src/screens/fleet.tsx` | `fleet04` | In progress (75%) |
| [FLT-05](#f-flt-05) Trip sheets, tolls and driver advances | `fleet_trip`, `fleet_trip_expense`, `fleet_toll`, `fleet_driver_txn` | `GET /api/fleet/trips`, `GET /api/fleet/trips/:id`, `GET /api/fleet/trip-sources/:vehicle`, `POST /api/fleet/trips`, `POST /api/fleet/trips/:id/expenses`, `DELETE /api/fleet/trips/:id/expenses/:eid`, `POST /api/fleet/trips/:id/close`, `POST /api/fleet/trips/:id/cancel`, `GET /api/fleet/tolls`, `POST /api/fleet/tolls/import`, `GET /api/fleet/driver-accounts`, `GET /api/fleet/drivers/:id/account`, `POST /api/fleet/drivers/:id/txn` | `web/src/screens/fleet.tsx` | `fleet05` | In progress (75%) |
| [FLT-06](#f-flt-06) Service plans, job cards and defects | `fleet_service_plan`, `fleet_job`, `fleet_defect`, `fleet_inspection` | `GET /api/fleet/service-plans`, `GET /api/fleet/service-due`, `POST /api/fleet/service-plans`, `PUT /api/fleet/service-plans/:id`, `GET /api/fleet/jobs`, `GET /api/fleet/jobs/:id`, `POST /api/fleet/jobs`, `POST /api/fleet/jobs/:id/parts`, `POST /api/fleet/jobs/:id/close`, `POST /api/fleet/jobs/:id/cancel`, `GET /api/fleet/defects`, `GET /api/fleet/defects/:id/photo`, `POST /api/fleet/defects`, `POST /api/fleet/defects/:id/dismiss`, `GET /api/fleet/inspections`, `GET /api/fleet/checklist` | `web/src/screens/fleet.tsx` | `fleet06` | In progress (75%) |
| [FLT-07](#f-flt-07) Tyres | `fleet_tyre`, `fleet_tyre_move` | `GET /api/fleet/tyres`, `GET /api/fleet/tyres/:id/history`, `POST /api/fleet/tyres`, `POST /api/fleet/tyres/:id/move` | `web/src/screens/fleet.tsx` | `fleet07` | In progress (75%) |
| [FLT-08](#f-flt-08) Cost per km and posting to books | `fleet_posting` | `GET /api/fleet/costs`, `GET /api/fleet/costs/trend`, `GET /api/fleet/unposted`, `POST /api/fleet/post`, `POST /api/fleet/jobs/:id/booked`, `GET /api/fleet/postings` | `web/src/screens/fleet.tsx` | `fleet08` | In progress (75%) |
| [FLT-09](#f-flt-09) Driver phone tab | `fleet_inspection`, `fleet_defect` | `GET /api/fleet-driver/me`, `POST /api/fleet-driver/inspection`, `POST /api/fleet-driver/defect`, `POST /api/fleet-driver/fuel`, `POST /api/fleet-driver/trip/start`, `POST /api/fleet-driver/trip/expense`, `POST /api/fleet-driver/trip/end` | `web/src/screens/fleet.tsx` | `fleet09` | In progress (75%) |
| [FLT-10](#f-flt-10) Fleet dashboard and alerts | `fleet_vehicle`, `fleet_document`, `fleet_posting` | `GET /api/fleet/dashboard`, `GET /api/fleet/alerts` | `web/src/screens/fleet.tsx` | `fleet10` | In progress (75%) |

<a id="t-15"></a>

# 15 ESG

<a id="t-15-1"></a>

## 15.1 ESG and BRSR

Sellable module: **ESG and BRSR** (`esg`; API `/api/esg`).

Migrations: `1050_esg.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [ESG-01](#f-esg-01) Setup: sites, settings and emission factors | `esg_settings`, `esg_site`, `esg_factor`, `esg_item_map`, `esg_spend_map`, `esg_lock` | `GET /api/esg/settings`, `PUT /api/esg/settings`, `GET /api/esg/sites`, `POST /api/esg/sites`, `PUT /api/esg/sites/:id`, `POST /api/esg/sites/from-branches`, `GET /api/esg/factors`, `POST /api/esg/factors`, `PUT /api/esg/factors/:id`, `GET /api/esg/maps`, `PUT /api/esg/maps/item`, `PUT /api/esg/maps/spend`, `POST /api/esg/maps/suggest`, `POST /api/esg/lock` | `web/src/screens/esg.tsx` | `esg01` (2 pass) | Built |
| [ESG-02](#f-esg-02) Energy and emissions data (Scope 1 and 2) | `esg_activity` | `GET /api/esg/activity`, `POST /api/esg/activity`, `PUT /api/esg/activity/:id`, `DELETE /api/esg/activity/:id`, `GET /api/esg/activity/:id/evidence`, `POST /api/esg/approve`, `POST /api/esg/activity/import`, `POST /api/esg/pull/books`, `POST /api/esg/pull/fleet` | `web/src/screens/esg.tsx` | `esg02` (2 pass) | Built |
| [ESG-03](#f-esg-03) Scope 3 and GHG inventory | — | `GET /api/esg/metrics` | `web/src/screens/esg.tsx` | `esg03` (1 pass) | In progress (70%) |
| [ESG-04](#f-esg-04) Water and waste | `esg_water`, `esg_waste` | `GET /api/esg/water`, `POST /api/esg/water`, `PUT /api/esg/water/:id`, `DELETE /api/esg/water/:id`, `GET /api/esg/waste`, `POST /api/esg/waste`, `PUT /api/esg/waste/:id`, `DELETE /api/esg/waste/:id` | `web/src/screens/esg.tsx` | `esg04` (1 pass) | Built |
| [ESG-05](#f-esg-05) Workforce and safety | `esg_safety` | `GET /api/esg/safety`, `POST /api/esg/safety`, `PUT /api/esg/safety/:id` | `web/src/screens/esg.tsx` | `esg05` (1 pass) | Built |
| [ESG-06](#f-esg-06) Governance register and policies | `esg_gov`, `esg_policy` | `GET /api/esg/gov`, `POST /api/esg/gov`, `PUT /api/esg/gov/:id`, `GET /api/esg/policies`, `PUT /api/esg/policies/:p` | `web/src/screens/esg.tsx` | `esg06` (1 pass) | Built |
| [ESG-07](#f-esg-07) Value chain partners | `esg_partner` | `GET /api/esg/partners`, `PUT /api/esg/partners/:ledger` | `web/src/screens/esg.tsx` | `esg07` (1 pass) | Built |
| [ESG-08](#f-esg-08) BRSR report and BRSR Core | `esg_answer` | `GET /api/esg/brsr`, `PUT /api/esg/answers`, `GET /api/esg/brsr-core` | `web/src/screens/esg.tsx` | `esg08` (1 pass) | Built |
| [ESG-09](#f-esg-09) MSME ESG scorecard | — | `GET /api/esg/scorecard` | `web/src/screens/esg.tsx` | `esg09` (2 pass) | In progress (70%) |
| [ESG-10](#f-esg-10) Targets and ESG dashboard | `esg_target` | `GET /api/esg/targets`, `POST /api/esg/targets`, `PUT /api/esg/targets/:id`, `DELETE /api/esg/targets/:id`, `GET /api/esg/dashboard` | `web/src/screens/esg.tsx` | `esg10` (1 pass) | Built |

<a id="t-15-2"></a>

## 15.2 Print formats

Sellable modules: **Accounting Core** (`core`) · **Sales and Billing** (`sales`; API `/api/recurring`, `/api/price-lists`, `/api/schemes`, `/api/margin`) · **Exports and Imports** (`exim`; API `/api/exim`) · **Inventory** (`inventory`; API `/api/kits`, `/api/reorder`, `/api/season-events`, `/api/inventory`, `/api/stock/ageing`, `/api/stock/count-sheet`, `/api/stock/counts`, `/api/stock/expiry`, `/api/stock/movement`, `/api/stock/reorder`, `/api/stock/transfers`, `/api/stock/journals`) · **Gate and Visitors** (`gate`; API `/api/visitors`) · **Warehouse** (`warehouse`; API `/api/warehouse`; needs inventory) · **ESG and BRSR** (`esg`; API `/api/esg`) · **Costing and MIS** (`costing`; API `/api/costing`) · **Internal Audit** (`audit`; API `/api/audit/caro`, `/api/audit/controls`, `/api/audit/duties`, `/api/audit/queries`, `/api/audit/summary`) · **Company Secretarial** (`secretarial`; API `/api/cs`) · **Payroll** (`payroll`; API `/api/payroll`, `/api/me/payslips`; needs hrms).

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [PRN-01](#f-prn-01) Quotations, orders and challans in the print template | — | `GET /api/print-templates/for/:voucher` | `web/src/screens/docview.tsx`, `web/src/screens/printtemplates.tsx` | `prn.tpl` | In progress (30%) |
| [PRN-02](#f-prn-02) Invoice print corrections | — | `GET /api/invoices/:id` | `web/src/screens/invoiceprint.tsx` | `prn.export` | In progress (30%) |
| [PRN-03](#f-prn-03) Export and SEZ place of supply | — | `POST /api/invoices` | `web/src/screens/salesinvoice.tsx` | `prn.export` | In progress (30%) |
| [PRN-04](#f-prn-04) Invoice PDF matches the printed invoice | — | `POST /api/invoices/:id/pdf` | `web/src/screens/invoiceprint.tsx` | `prn.pdf` | In progress (30%) |
| [PRN-06](#f-prn-06) Voucher print (receipt, payment, journal, contra) | — | `GET /api/vouchers/:id/print` | `web/src/screens/voucherprint.tsx` | `prn.voucher` | In progress (55%) |
| [PRN-08](#f-prn-08) Reminder letter and payslip prints | — | `GET /api/reminders/:id/letter`, `GET /api/payroll/payslips/:id` | `web/src/screens/reminders.tsx`, `web/src/screens/payroll.tsx` | `prn.letter` | In progress (55%) |
| [PRN-09](#f-prn-09) Gate pass, visitor pass and barcode labels | — | — | `web/src/screens/visitors.tsx`, `web/src/screens/serials.tsx` | — | In progress (35%) |
| [PRN-10](#f-prn-10) Pick list and packing list prints | — | — | `web/src/screens/warehouse.tsx` | — | In progress (35%) |
| [PRN-11](#f-prn-11) Export packing list with exporter IEC | `1650_company_iec.sql` | `PUT /api/company/profile`, `GET /api/exim/exports` | `web/src/screens/setup.tsx`, `web/src/screens/exim.tsx` | `prn.iec` | In progress (55%) |
| [PRN-12](#f-prn-12) HR letter print | — | `GET /api/hrms/letters/:id` | `web/src/screens/hrmsplus.tsx` | `prn.minutes` | In progress (55%) |
| [PRN-13](#f-prn-13) Board meeting notice and minutes | — | `PUT /api/cs/meetings/:id`, `POST /api/cs/meetings/:id/sign` | `web/src/screens/secretarial.tsx` | `prn.minutes` | In progress (55%) |
| [PRN-14](#f-prn-14) Customer portal statement print | — | `GET /api/cp/statement` | `web/src/screens/customerapp.tsx` | — | In progress (55%) |
| [PRN-15](#f-prn-15) Report prints | — | — | `web/src/screens/costing.tsx`, `web/src/screens/esg.tsx`, `web/src/screens/internalaudit.tsx` | — | In progress (35%) |

<a id="t-16"></a>

# 16 Production

<a id="t-16-1"></a>

## 16.1 Manufacturing

Sellable modules: **GST Returns and e-Invoice** (`gst`; API `/api/gst/gstr1`, `/api/gst/gstr3b`, `/api/gst/gstr2b`, `/api/gst/gstr9`, `/api/gst/ims`, `/api/gst/itc-register`, `/api/gst/checks`, `/api/gst/cmp08`, `/api/gst/qrmp`, `/api/gst/audit`, `/api/einvoice`, `/api/ewaybill`, `/api/itc04`) · **Inventory** (`inventory`; API `/api/kits`, `/api/reorder`, `/api/season-events`, `/api/inventory`, `/api/stock/ageing`, `/api/stock/count-sheet`, `/api/stock/counts`, `/api/stock/expiry`, `/api/stock/movement`, `/api/stock/reorder`, `/api/stock/transfers`, `/api/stock/journals`) · **Manufacturing** (`manufacturing`; API `/api/production-orders`, `/api/mfg`, `/api/jobwork`; needs inventory) · **Quality** (`quality`; API `/api/qc`; needs inventory).

Migrations: `004_items.sql`, `020_orders.sql`, `024_stock_transfer.sql`, `036_manufacturing.sql`, `075_quality.sql`, `076_jobwork.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [MFG-01](#f-mfg-01) Bill of materials | `bom`, `bom_line` | `GET /api/boms`, `POST /api/boms`, `PUT /api/boms/:id`, `GET /api/boms/:id/explode` | `web/src/screens/manufacturing.tsx` | `mfg.bom` | In progress (75%) |
| [MFG-02](#f-mfg-02) Production entry and orders | `production_order`, `stock_doc` | `GET /api/production-orders`, `POST /api/production-orders`, `GET /api/production-orders/:id`, `POST /api/production-orders/:id/close`, `POST /api/production-orders/:id/cancel`, `POST /api/stock/journals` | `web/src/screens/manufacturing.tsx`, `web/src/screens/stockjournal.tsx` | `mfg.production` | In progress (75%) |
| [MFG-03](#f-mfg-03) Work in progress | `godown`, `production_order`, `stock_doc` | `POST /api/production-orders/:id/issue`, `POST /api/production-orders/:id/produce`, `POST /api/production-orders/:id/return`, `GET /api/mfg/wip` | `web/src/screens/manufacturing.tsx`, `web/src/screens/mfgplan.tsx` | `wip` | In progress (75%) |
| [MFG-04](#f-mfg-04) Job work in and out (ITC-04) | `godown`, `jobwork_doc` | `POST /api/jobwork/out/challans`, `POST /api/jobwork/out/receipts`, `POST /api/jobwork/in/receipts`, `GET /api/itc04` | `web/src/screens/jobwork.tsx` | `jobwork` | In progress (75%) |
| [MFG-05](#f-mfg-05) Scrap and by-products | `bom_line`, `stock_doc` | `GET /api/mfg/scrap` | `web/src/screens/mfgplan.tsx` | `mfgplan` | In progress (75%) |
| [MFG-06](#f-mfg-06) Material planning (MRP) | `production_order`, `trade_doc` | `GET /api/mfg/mrp` | `web/src/screens/mfgplan.tsx` | `mfgplan` | In progress (75%) |
| [MFG-07](#f-mfg-07) Quality checks | `qc_inspection`, `qc_plan` | `PUT /api/qc/plans/:item_id`, `GET /api/qc/pending`, `POST /api/qc/inspections`, `GET /api/qc/summary` | `web/src/screens/quality.tsx` | `quality` | In progress (75%) |
| [MFG-08](#f-mfg-08) Product costing | `bom`, `stock_doc` | `GET /api/mfg/costing` | `web/src/screens/mfgplan.tsx` | `mfgplan` | In progress (75%) |

<a id="t-16-2"></a>

## 16.2 Plant maintenance

Sellable module: **Plant Maintenance** (`maintenance`; API `/api/maintenance`).

Migrations: `156_maintenance.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [PM-01](#f-pm-01) Machine register | `machine`, `machine_reading` | `GET /api/maintenance/machines`, `POST /api/maintenance/machines`, `PUT /api/maintenance/machines/:id`, `POST /api/maintenance/machines/:id/reading` | `web/src/screens/maintenance.tsx` | `maint` | In progress (75%) |
| [PM-02](#f-pm-02) Preventive maintenance | `pm_plan` | `GET /api/maintenance/plans`, `POST /api/maintenance/plans`, `PUT /api/maintenance/plans/:id`, `POST /api/maintenance/jobs` | `web/src/screens/maintenance.tsx` | `maint` | In progress (75%) |
| [PM-03](#f-pm-03) Breakdowns, spares and downtime | `maint_job` | `POST /api/maintenance/jobs/:id/spares`, `POST /api/maintenance/jobs/:id/close`, `GET /api/maintenance/analysis` | `web/src/screens/maintenance.tsx` | `maint` | In progress (75%) |

<a id="t-16-3"></a>

## 16.3 Shop floor

Sellable module: **Shop Floor** (`shopfloor`; API `/api/shopfloor`).

Migrations: `165_shopfloor.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [SFC-01](#f-sfc-01) Floor production entry | `floor_entry`, `machine_rate` | `GET /api/shopfloor/setup`, `PUT /api/shopfloor/rates`, `GET /api/shopfloor/entries`, `POST /api/shopfloor/entries`, `POST /api/shopfloor/entries/:id/cancel` | `web/src/screens/shopfloor.tsx` | `sfc` | In progress (75%) |
| [SFC-02](#f-sfc-02) Machine efficiency (OEE) | `floor_entry` | `GET /api/shopfloor/oee` | `web/src/screens/shopfloor.tsx` | `sfc` | In progress (75%) |

<a id="t-16-4"></a>

## 16.4 Product lifecycle

Sellable module: **Product Lifecycle (PLM)** (`plm`; API `/api/plm`).

Migrations: `1100_plm.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [PLM-01](#f-plm-01) Parts and products | `plm_part`, `plm_part_mfr`, `plm_part_rev` | `GET /api/plm/parts`, `POST /api/plm/parts`, `PUT /api/plm/parts/:id`, `POST /api/plm/parts/:id/lifecycle`, `POST /api/plm/parts/from-boms` | `web/src/screens/plm.tsx` | `plm02`, `plm01` | In progress (75%) |
| [PLM-02](#f-plm-02) BOM revisions, compare and where-used | `plm_bom`, `plm_bom_line` | `GET /api/plm/boms`, `POST /api/plm/boms`, `PUT /api/plm/boms/:id`, `POST /api/plm/boms/:id/release`, `GET /api/plm/boms/compare`, `GET /api/plm/boms/:id/tree`, `GET /api/plm/where-used/:id` | `web/src/screens/plm.tsx` | `plm03` | In progress (75%) |
| [PLM-03](#f-plm-03) Drawings and documents | `plm_doc`, `plm_doc_file` | `GET /api/plm/docs`, `POST /api/plm/docs`, `POST /api/plm/docs/:id/checkout`, `POST /api/plm/docs/:id/files`, `POST /api/plm/docs/:id/release`, `POST /api/plm/docs/:id/revise` | `web/src/screens/plm.tsx` | `plm06` | In progress (75%) |
| [PLM-04](#f-plm-04) Change requests | `plm_ecr` | `GET /api/plm/ecrs`, `POST /api/plm/ecrs`, `POST /api/plm/ecrs/:id/decide`, `POST /api/plm/ecrs/:id/convert` | `web/src/screens/plm.tsx` | `plm07` | In progress (75%) |
| [PLM-05](#f-plm-05) Engineering change orders | `plm_eco`, `plm_eco_event` | `GET /api/plm/ecos`, `POST /api/plm/ecos`, `PUT /api/plm/ecos/:id`, `POST /api/plm/ecos/:id/apply`, `POST /api/plm/ecos/:id/cancel` | `web/src/screens/plm.tsx` | `plm04`, `plm05` | In progress (75%) |
| [PLM-06](#f-plm-06) Change impact | `plm_bom`, `plm_eco` | `GET /api/plm/ecos/:id/impact` | `web/src/screens/plm.tsx` | `plm05`, `plm07` | In progress (75%) |
| [PLM-07](#f-plm-07) Change stages and approvers | `plm_stage`, `plm_eco_event` | `GET /api/plm/stages`, `PUT /api/plm/stages/:kind`, `POST /api/plm/ecos/:id/approve`, `POST /api/plm/ecos/:id/reject`, `POST /api/plm/ecos/:id/move` | `web/src/screens/plm.tsx` | `plm05`, `plm04` | In progress (75%) |
| [PLM-08](#f-plm-08) PLM dashboard, product history and alerts | `plm_part_rev`, `plm_eco` | `GET /api/plm/dashboard`, `GET /api/plm/alerts`, `GET /api/plm/parts/:id` | `web/src/screens/plm.tsx` | `plm08` | In progress (75%) |

<a id="t-17"></a>

# 17 HRMS

<a id="t-17-1"></a>

## 17.1 Payroll and HR

Sellable modules: **HRMS** (`hrms`; API `/api/hrms`, `/api/hr/attendance`, `/api/hr/holidays`, `/api/hr/leave-balance`, `/api/hr/leave-types`, `/api/hr/leaves`, `/api/me/assets`, `/api/me/att-requests`, `/api/me/exit`, `/api/me/letters`, `/api/me/resign`, `/api/me/trainings`, `/api/me/leaves`) · **Payroll** (`payroll`; API `/api/payroll`, `/api/me/payslips`; needs hrms) · **Expense Claims and Travel** (`claims`; API `/api/claims`, `/api/trips`, `/api/travel`, `/api/me/travel`, `/api/me/expense-heads`; needs hrms).

Migrations: `088_hr.sql`, `089_payroll.sql`, `090_payroll_statutory.sql`, `091_salary_tds.sql`, `092_loans_gratuity_nps.sql`, `093_expense_claims.sql`, `152_hrms.sql`, `171_hrms_more.sql`, `403_travel.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [HR-01](#f-hr-01) Employees, attendance and leave | `attendance`, `employee`, `holiday`, `leave_opening`, `leave_request`, `leave_type` | `GET /api/hr/employees`, `POST /api/hr/employees`, `GET /api/hr/attendance`, `POST /api/hr/attendance/bulk`, `POST /api/hr/leaves`, `POST /api/hr/leaves/:id/:action`, `GET /api/hr/leave-balance/:employee` | `web/src/screens/hr.tsx` | `hr` | In progress (75%) |
| [HR-02](#f-hr-02) Salary structures and payslips | `payroll_run`, `payslip`, `salary_component`, `salary_structure` | `GET /api/payroll/components`, `PUT /api/payroll/structure/:employee`, `GET /api/payroll/preview`, `POST /api/payroll/runs`, `PUT /api/payroll/runs/:id/adjust/:employee`, `POST /api/payroll/runs/:id/post`, `POST /api/payroll/runs/:id/pay`, `GET /api/payroll/payslips/:id` | `web/src/screens/payroll.tsx` | `payroll` | In progress (75%) |
| [HR-03](#f-hr-03) PF, ESI, professional tax, LWF | `statutory_payment` | `GET /api/payroll/statutory`, `GET /api/payroll/statutory/rules`, `POST /api/payroll/statutory/pay` | `web/src/screens/payroll.tsx` | `statutory` | In progress (75%) |
| [HR-04](#f-hr-04) Salary TDS and Form 130 | `tax_declaration` | `GET /api/payroll/tax`, `PUT /api/payroll/tax/:employee`, `GET /api/payroll/form130/:employee`, `GET /api/payroll/form138` | `web/src/screens/payroll.tsx` | `salary tax` | In progress (75%) |
| [HR-05](#f-hr-05) Gratuity, NPS, loans and advances | `employee_loan` | `GET /api/payroll/loans`, `POST /api/payroll/loans`, `POST /api/payroll/loans/:id/:action`, `GET /api/payroll/gratuity`, `POST /api/payroll/gratuity/provision`, `POST /api/payroll/gratuity/pay/:employee` | `web/src/screens/payroll.tsx` | `benefits` | In progress (75%) |
| [HR-06](#f-hr-06) Expense claims | `expense_claim`, `expense_claim_line`, `expense_receipt` | `GET /api/claims`, `POST /api/claims`, `PUT /api/claims/:id`, `POST /api/claims/:id/receipts`, `POST /api/claims/:id/:action` | `web/src/screens/claims.tsx` | `claims` | In progress (75%) |
| [HR-07](#f-hr-07) Biometric attendance import | `punch_import`, `punch` | `POST /api/hrms/punches/preview`, `POST /api/hrms/punches/import`, `GET /api/hrms/punch-imports`, `GET /api/hrms/day` | `web/src/screens/hrms.tsx` | `hrms` | In progress (75%) |
| [HR-08](#f-hr-08) Shifts and roster | `shift`, `roster` | `GET /api/hrms/shifts`, `POST /api/hrms/shifts`, `PUT /api/hrms/shifts/:id`, `GET /api/hrms/staff`, `PUT /api/hrms/staff/:id`, `GET /api/hrms/roster`, `PUT /api/hrms/roster` | `web/src/screens/hrms.tsx` | `hrms` | In progress (75%) |
| [HR-09](#f-hr-09) Full and final settlement | `exit_settlement` | `POST /api/hrms/exits/preview`, `POST /api/hrms/exits`, `GET /api/hrms/exits`, `POST /api/hrms/exits/:id/post`, `POST /api/hrms/exits/:id/pay`, `POST /api/hrms/exits/:id/cancel` | `web/src/screens/hrms.tsx` | `hrms` | In progress (75%) |
| [HR-10](#f-hr-10) Recruitment and onboarding | `job_opening`, `candidate`, `onboarding_task` | `GET /api/hrms/openings`, `POST /api/hrms/openings`, `GET /api/hrms/candidates`, `POST /api/hrms/candidates`, `PUT /api/hrms/candidates/:id`, `POST /api/hrms/candidates/:id/join`, `GET /api/hrms/onboarding`, `PUT /api/hrms/onboarding/task/:id` | `web/src/screens/hrms.tsx` | `hrms` | In progress (75%) |
| [HR-11](#f-hr-11) Appraisals | `appraisal_cycle`, `appraisal` | `GET /api/hrms/cycles`, `POST /api/hrms/cycles`, `GET /api/hrms/cycles/:id`, `PUT /api/hrms/appraisals/:id`, `POST /api/hrms/appraisals/:id/apply`, `POST /api/hrms/cycles/:id/close` | `web/src/screens/hrms.tsx` | `hrms` | In progress (75%) |
| [HR-12](#f-hr-12) Organisation: departments, grades, positions, org chart | `org_department`, `org_grade`, `org_designation`, `org_position` | `GET /api/hrms/org/departments`, `POST /api/hrms/org/grades`, `PUT /api/hrms/org/positions`, `GET /api/hrms/org/chart` | `web/src/screens/hrmsmore.tsx` | `hrms` | In progress (50%) |
| [HR-13](#f-hr-13) Attendance corrections (regularisation) | `att_request` | `POST /api/me/att-requests`, `POST /api/me/att-requests/:id/:act`, `GET /api/hrms/att-requests` | `web/src/screens/hrmsmore.tsx` | `hrms` | In progress (50%) |
| [HR-14](#f-hr-14) Training and skills matrix | `training`, `training_seat`, `skill`, `employee_skill` | `POST /api/hrms/trainings`, `POST /api/hrms/trainings/:id/:act`, `GET /api/hrms/training-compliance`, `GET /api/hrms/skill-matrix` | `web/src/screens/hrmsmore.tsx` | `hrms` | In progress (50%) |
| [HR-15](#f-hr-15) HR letters and assets with people | `hr_letter_template`, `hr_letter`, `emp_asset` | `POST /api/hrms/letters`, `GET /api/hrms/letter-templates`, `POST /api/hrms/emp-assets`, `POST /api/hrms/emp-assets/:id/return` | `web/src/screens/hrmsmore.tsx` | `hrms` | In progress (50%) |
| [HR-16](#f-hr-16) Exit and clearance | `exit_case`, `exit_clearance` | `POST /api/me/resign`, `POST /api/hrms/exit-cases`, `POST /api/hrms/exit-cases/:id/:act`, `PUT /api/hrms/exit-cases/:id/clearance/:item` | `web/src/screens/hrmsmore.tsx` | `hrms` | In progress (50%) |
| [HR-17](#f-hr-17) HR analytics | — | `GET /api/hrms/analytics` | `web/src/screens/hrmsmore.tsx` | `hrms` | In progress (30%) |
| [HR-31](#f-hr-31) Travel and expense: trips, advances, allowances, claims into payroll | `travel_policy`, `trip` | `GET /api/travel/policy`, `PUT /api/travel/policy`, `GET /api/me/travel`, `GET /api/trips`, `GET /api/trips/:id`, `POST /api/trips`, `POST /api/trips/:id/:action` | `web/src/screens/travel.tsx`, `web/src/screens/mobile.tsx` | `travel.` | In progress (75%) |

<a id="t-17-2"></a>

## 17.2 Staff planning

Sellable module: **Staff Planning** (`staffplan`; API `/api/pln`, `/api/me/schedule`, `/api/me/shift-requests`).

Migrations: `1400_appointments_planning.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [STP-01](#f-stp-01) Planning roles and staff | `pln_role`, `pln_member` | `GET /api/pln/lists`, `POST /api/pln/roles`, `PUT /api/pln/roles/:id`, `PUT /api/pln/members/:emp` | `web/src/screens/pln.tsx` | `stp01` | In progress (50%) |
| [STP-02](#f-stp-02) Planning board with clashes | `pln_shift` | `GET /api/pln/board`, `POST /api/pln/shifts`, `PUT /api/pln/shifts/:id`, `DELETE /api/pln/shifts/:id` | `web/src/screens/pln.tsx` | `stp02`, `stp.rules` | In progress (50%) |
| [STP-03](#f-stp-03) Templates, copy week, auto-plan and publish | `pln_template` | `GET /api/pln/templates`, `POST /api/pln/templates`, `POST /api/pln/templates/generate`, `POST /api/pln/copy-week`, `POST /api/pln/auto-plan`, `POST /api/pln/publish`, `POST /api/pln/push-roster` | `web/src/screens/pln.tsx` | `stp03` | In progress (50%) |
| [STP-04](#f-stp-04) My schedule, open shifts, swaps | `pln_request` | `GET /api/me/schedule`, `POST /api/me/shift-requests`, `GET /api/pln/requests`, `POST /api/pln/requests/:id/decide` | `web/src/screens/pln.tsx` | `stp04` | In progress (50%) |
| [STP-05](#f-stp-05) Planning analysis | — | `GET /api/pln/analysis` | `web/src/screens/pln.tsx` | `stp05` | In progress (30%) |

<a id="t-18"></a>

# 18 Across the app

<a id="t-18-1"></a>

## 18.1 Platform services

Sellable modules: **Accounting Core** (`core`) · **Tax Compliance** (`compliance`; API `/api/msme`, `/api/compliance`, `/api/radar`, `/api/gst/notices`, `/api/gst/notice-ai`) · **Sales and Billing** (`sales`; API `/api/recurring`, `/api/price-lists`, `/api/schemes`, `/api/margin`).

Migrations: `001_platform.sql`, `003_accounting.sql`, `004_items.sql`, `006_auth.sql`, `019_stock.sql`, `020_orders.sql`, `049_gst_notice.sql`, `050_tds.sql`, `053_compliance.sql`, `054_alert_snooze.sql`, `055_report_view.sql`, `056_import_run.sql`, `057_company_backup.sql`, `078_approvals.sql`, `079_custom_fields.sql`, `084_portal.sql`, `095_report_builder.sql`, `096_open_api.sql`, `097_addons_invites.sql`, `168_vendor_logins.sql`, `400_migration.sql`, `401_approvals_more.sql`, `405_audit_trail.sql`, `500_user_access.sql`, `900_console.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [PLT-01](#f-plt-01) Roles and permissions | `app_session`, `app_user`, `role`, `user_company` | `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` | `web/src/screens/login.tsx` | `plat.auth`, `plat.roles` | In progress (75%) |
| [PLT-02](#f-plt-02) Audit trail (edit log) | `audit_log` | `GET /api/audit`, `GET /api/audit/choices` | `web/src/screens/audittrail.tsx` | `plat.audit`, `audit.log` | In progress (75%) |
| [PLT-03](#f-plt-03) Approval workflows | `approval_request`, `approval_rule` | `POST /api/approval-rules`, `GET /api/approvals`, `POST /api/approvals/:id/decide` | `web/src/screens/approvals.tsx` | `approvals` | In progress (75%) |
| [PLT-04](#f-plt-04) Compliance calendar | `compliance_done`, `gst_notice`, `gst_registration`, `tds_entry` | `GET /api/compliance/calendar`, `POST /api/compliance/done`, `DELETE /api/compliance/done` | `web/src/screens/compliance.tsx` | `compliance.calendar` | In progress (75%) |
| [PLT-05](#f-plt-05) Dashboards | `voucher`, `voucher_item`, `voucher_line` | `GET /api/dashboard` | `web/src/screens/home.tsx` | `dashboard` | In progress (75%) |
| [PLT-06](#f-plt-06) Custom fields | `custom_field`, `custom_value` | `POST /api/custom-fields`, `PUT /api/custom/:entity/:id`, `GET /api/custom/:entity` | `web/src/screens/customfields.tsx` | `customfields` | In progress (75%) |
| [PLT-07](#f-plt-07) Report builder | `saved_report` | `GET /api/reports/builder/sources`, `POST /api/reports/builder/run`, `GET /api/reports/saved`, `POST /api/reports/saved`, `DELETE /api/reports/saved/:id` | `web/src/screens/reportbuilder.tsx` | `rb.run`, `rb.safe`, `rb.saved` | In progress (75%) |
| [PLT-08](#f-plt-08) Open API and integrations | `api_key`, `webhook`, `webhook_delivery` | `GET /api/integrations`, `POST /api/integrations/keys`, `POST /api/integrations/keys/:id/revoke`, `POST /api/integrations/webhooks`, `POST /api/integrations/webhooks/:id/:action` | `web/src/screens/integrations.tsx` | `api.keys`, `api.webhooks` | In progress (75%) |
| [PLT-09](#f-plt-09) Tally and Excel import | `import_run` | `POST /api/import/preview`, `POST /api/import/run`, `GET /api/import/runs` | `web/src/screens/imports.tsx` | `import:` | In progress (75%) |
| [PLT-10](#f-plt-10) Regional languages | `ledger` | `PUT /api/ledgers/:id` | `web/src/screens/Shell.tsx`, `web/src/screens/invoice.tsx`, `web/src/screens/ledgers.tsx` | `lang.print`, `lang.menu`, `lang.ledger` | In progress (75%) |
| [PLT-11](#f-plt-11) Multi-company consolidation | `company`, `user_company` | `GET /api/reports/consolidated`, `GET /api/reports/consolidated/companies` | `web/src/screens/consolidation.tsx` | `con.combine`, `con.access` | In progress (75%) |
| [PLT-12](#f-plt-12) Backup and restore | `company_backup` | `GET /api/backups`, `POST /api/backups`, `GET /api/backups/:id/download`, `POST /api/backups/restore`, `POST /api/session/company` | `web/src/screens/Shell.tsx`, `web/src/screens/backups.tsx` | `backup:` | In progress (75%) |
| [PLT-13](#f-plt-13) CA multi-client access | `app_user`, `company_invite`, `user_company` | `GET /api/users/me/clients`, `GET /api/users`, `POST /api/users`, `PUT /api/users/:id`, `DELETE /api/users/:id`, `POST /api/users/me/invites/:id/:act` | `web/src/screens/practice.tsx` | `ca.users`, `ca.clients` | In progress (75%) |
| [PLT-14](#f-plt-14) Data encryption and password policy | `app_user`, `login_event` | `POST /api/auth/password` | `web/src/screens/audittrail.tsx` | `plat.password` | In progress (75%) |
| [PLT-15](#f-plt-15) Global search | `gst_notice`, `item`, `ledger`, `trade_doc`, `voucher` | `GET /api/search` | `web/src/screens/Shell.tsx` | `search` | In progress (75%) |
| [PLT-16](#f-plt-16) Saved report views and filters | `report_view` | `GET /api/views`, `POST /api/views`, `DELETE /api/views/:id` | `web/src/screens/daybook.tsx`, `web/src/screens/ledgerreport.tsx`, `web/src/screens/statements.tsx`, `web/src/screens/trialbalance.tsx` | `views` | In progress (75%) |
| [PLT-17](#f-plt-17) Notifications and alerts | `alert_snooze` | `GET /api/alerts`, `POST /api/alerts/snooze` | `web/src/screens/Shell.tsx` | `alerts` | In progress (75%) |
| [PLT-18](#f-plt-18) Export to Excel, PDF, JSON and XML | `item`, `ledger`, `voucher` | `GET /api/export/:what`, `POST /api/export/table` | `web/src/screens/exports.tsx`, `web/src/screens/trialbalance.tsx` | `export:` | In progress (75%) |
| [PLT-19](#f-plt-19) Customisation and add-ons | `addon_install` | `GET /api/addons`, `POST /api/addons/install/:key`, `POST /api/addons/file`, `POST /api/addons/:id/remove`, `GET /api/addons/export` | `web/src/screens/addons.tsx` | `addon.catalogue`, `addon.file` | In progress (75%) |
| [PLT-20](#f-plt-20) Split company data by year | `company`, `fiscal_year` | `GET /api/company/split`, `POST /api/company/split` | `web/src/screens/split.tsx` | `split` (0 pass) | In progress (75%) |
| [PLT-31](#f-plt-31) Move from Tally or Busy in one step | `import_voucher_map`, `import_run` | `POST /api/migrate/preview`, `POST /api/migrate/run`, `GET /api/migrate/runs`, `POST /api/migrate/runs/:id/undo` | `web/src/screens/migrate.tsx` | `migrate.` | In progress (75%) |
| [PLT-32](#f-plt-32) Approval limits and phone approvals | `approval_rule`, `approval_request`, `approval_delegate` | `GET /api/approvals/:id`, `GET /api/approval-delegates`, `POST /api/approval-delegates`, `DELETE /api/approval-delegates/:id`, `POST /api/approvals/escalate` | `web/src/screens/approvals.tsx`, `web/src/screens/mobile.tsx` | `approvals.` | In progress (75%) |
| [PLT-33](#f-plt-33) Audit trail report for auditors (Companies Act rule 3(1), 11(g)) | `audit_seal` | `GET /api/audit-trail/report`, `POST /api/audit-trail/verify`, `GET /api/audit-trail/export` | `web/src/screens/auditreport.tsx` | `audit.` | In progress (75%) |
| [USR-01](#f-usr-01) Users and login settings | `user_setting`, `user_company` | `GET /api/access/users`, `POST /api/access/users`, `PUT /api/access/users/:id`, `POST /api/access/users/:id/password`, `POST /api/access/users/:id/signout`, `POST /api/access/users/:id/status` | `web/src/screens/access.tsx` | `access.users`, `access.login`, `access.limits` | In progress (75%) |
| [USR-02](#f-usr-02) Permission profiles | `access_profile` | `GET /api/access/profiles`, `POST /api/access/profiles`, `PUT /api/access/profiles/:id`, `DELETE /api/access/profiles/:id` | `web/src/screens/access.tsx` | `access.map`, `access.clamp`, `access.profiles`, `access.enforce` | In progress (75%) |
| [USR-03](#f-usr-03) External user management | `company_invite`, `vendor_login`, `portal_link` | `GET /api/access/external`, `POST /api/access/external/:kind/:id/:act`, `PUT /api/access/external/outside/:id`, `POST /api/access/external/invite` | `web/src/screens/access.tsx` | `access.external` | In progress (75%) |
| [USR-04](#f-usr-04) Sessions and sign-ins | `app_session`, `login_event` | `GET /api/access/sessions`, `POST /api/access/sessions/:id/end` | `web/src/screens/access.tsx` | `access.sessions` | In progress (75%) |
| [USR-05](#f-usr-05) Access review | `access_profile` | `GET /api/access/review` | `web/src/screens/access.tsx` | `access.sessions` | In progress (75%) |
| [CON-01](#f-con-01) Console for Numera staff | `console_log` | `GET /api/console/me`, `GET /api/console/overview` | `web/src/screens/console.tsx` | `console` | In progress (75%) |
| [CON-02](#f-con-02) Customers and their companies | `tenant`, `console_log` | `GET /api/console/customers`, `POST /api/console/customers`, `GET /api/console/customers/:id`, `PUT /api/console/customers/:id`, `POST /api/console/customers/:id/status`, `POST /api/console/customers/:id/companies`, `POST /api/console/customers/:id/owner`, `POST /api/console/users/:id/password`, `GET /api/console/companies` | `web/src/screens/console.tsx` | `console` | In progress (75%) |
| [CON-03](#f-con-03) Module activation per company | `company_module` | `GET /api/console/modules`, `POST /api/console/modules`, `POST /api/console/modules/reset` | `web/src/screens/console.tsx`, `web/src/screens/Shell.tsx` | `console`, `modules` | In progress (75%) |
| [CON-04](#f-con-04) Plans and subscriptions | `console_plan`, `console_subscription` | `GET /api/console/plans`, `POST /api/console/plans`, `PUT /api/console/plans/:code`, `POST /api/console/customers/:id/subscription`, `PUT /api/console/customers/:id/subscription` | `web/src/screens/console.tsx` | `console` | In progress (75%) |
| [CON-05](#f-con-05) Trial management | `console_subscription` | `GET /api/console/trials`, `POST /api/console/customers/:id/trial` | `web/src/screens/console.tsx` | `console` | In progress (75%) |
| [CON-06](#f-con-06) Demo management | `demo_account` | `GET /api/console/demos`, `POST /api/console/demos`, `POST /api/console/demos/:id/reset`, `POST /api/console/demos/:id/extend`, `POST /api/console/demos/:id/end`, `DELETE /api/console/demos/:id`, `POST /api/console/demo-sources` | `web/src/screens/console.tsx` | `console` | In progress (75%) |
| [CON-07](#f-con-07) Account gate on every request | `company_module` | `GET /api/auth/me` | `web/src/screens/Shell.tsx` | `console`, `modules` | In progress (75%) |
| [CON-08](#f-con-08) Console log | `console_log` | `GET /api/console/log` | `web/src/screens/console.tsx` | `console` | In progress (75%) |

<a id="t-18-2"></a>

## 18.2 Editions

Sellable module: **Accounting Core** (`core`).

Migrations: `001_platform.sql`, `006_auth.sql`, `083_visitors.sql`, `087_sync.sql`, `088_hr.sql`, `089_payroll.sql`, `093_expense_claims.sql`, `250_phone_app.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [EDN-01](#f-edn-01) Cloud web app | `company`, `app_user`, `app_session` | `GET /api/health`, `GET /api/progress`, `POST /api/auth/login` | `web/src/screens/home.tsx`, `web/src/screens/login.tsx`, `web/src/screens/progress.tsx` | `plat.auth` | In progress (75%) |
| [EDN-02](#f-edn-02) Mobile app (view and quick actions) | `expense_claim`, `gate_entry`, `leave_request`, `payslip`, `role`, `push_subscription`, `client_request` | `GET /api/me/home`, `GET /api/me/employee`, `GET /api/me/payslips`, `GET /api/me/payslips/:id`, `GET /api/me/leaves`, `GET /api/me/expense-heads`, `GET /api/push/key`, `POST /api/push/subscribe`, `POST /api/push/unsubscribe`, `POST /api/push/test` | `web/src/screens/mobile.tsx` | `me:`, `phone.` | In progress (75%) |
| [EDN-03](#f-edn-03) Desktop with local data | `schema_migrations` | `GET /api/first-run`, `POST /api/first-run`, `GET /api/desktop`, `PUT /api/desktop/ai-key` | `web/src/screens/desktop.tsx`, `web/src/screens/login.tsx` | `desktop: first run`, `desktop: this computer` | In progress (55%) |
| [EDN-04](#f-edn-04) LAN multi-user on office server | `app_session`, `user_company` | `PUT /api/desktop/mode` | `web/src/screens/desktop.tsx` | `desktop: office-network`, `desktop: this computer` | In progress (55%) |
| [EDN-05](#f-edn-05) Optional cloud sync for desktop | `sync_key`, `sync_snapshot` | `POST /api/sync/keys`, `POST /api/sync/upload`, `GET /api/sync/latest`, `PUT /api/desktop/sync`, `POST /api/desktop/sync/now`, `POST /api/desktop/sync/restore` | `web/src/screens/desktop.tsx` | `desktop: cloud copy` | In progress (55%) |

<a id="t-18-3"></a>

## 18.3 AI and smart features

Sellable modules: **Accounting Core** (`core`) · **GST Returns and e-Invoice** (`gst`; API `/api/gst/gstr1`, `/api/gst/gstr3b`, `/api/gst/gstr2b`, `/api/gst/gstr9`, `/api/gst/ims`, `/api/gst/itc-register`, `/api/gst/checks`, `/api/gst/cmp08`, `/api/gst/qrmp`, `/api/gst/audit`, `/api/einvoice`, `/api/ewaybill`, `/api/itc04`) · **Tax Compliance** (`compliance`; API `/api/msme`, `/api/compliance`, `/api/radar`, `/api/gst/notices`, `/api/gst/notice-ai`) · **Sales and Billing** (`sales`; API `/api/recurring`, `/api/price-lists`, `/api/schemes`, `/api/margin`) · **Inventory** (`inventory`; API `/api/kits`, `/api/reorder`, `/api/season-events`, `/api/inventory`, `/api/stock/ageing`, `/api/stock/count-sheet`, `/api/stock/counts`, `/api/stock/expiry`, `/api/stock/movement`, `/api/stock/reorder`, `/api/stock/transfers`, `/api/stock/journals`).

Migrations: `001_platform.sql`, `003_accounting.sql`, `004_items.sql`, `011_bank.sql`, `019_stock.sql`, `040_gstr2b.sql`, `045_ims.sql`, `046_einvoice.sql`, `048_ewaybill.sql`, `050_tds.sql`, `053_compliance.sql`, `081_season_events.sql`, `086_ai.sql`, `099_notice_assistant.sql`, `150_month_close.sql`, `151_benchmarks.sql`.

| Feature | Tables | API routes | Screens | Tests | Status |
|---|---|---|---|---|---|
| [AI-01](#f-ai-01) Purchase bill scanning | `ai_draft`, `ai_usage` | `POST /api/ai/bills`, `GET /api/ai/drafts`, `PUT /api/ai/drafts/:id`, `POST /api/ai/drafts/:id/post` | `web/src/screens/ai.tsx` | `ai: bill photo` | In progress (75%) |
| [AI-02](#f-ai-02) Trusted-supplier auto-approval | `ai_draft` | `GET /api/ai/trust` | `web/src/screens/ai.tsx` | `ai: bill photo` | In progress (75%) |
| [AI-03](#f-ai-03) Chat assistant over the books | `ai_question`, `ai_usage` | `POST /api/ai/ask`, `GET /api/ai/questions`, `GET /api/ai/status` | `web/src/screens/ai.tsx` | `ai: question` | In progress (75%) |
| [AI-04](#f-ai-04) Invoice drafted from a prompt | `ai_draft` | `POST /api/ai/invoice` | `web/src/screens/ai.tsx` | `ai: typed or spoken` | In progress (75%) |
| [AI-05](#f-ai-05) Bank transaction suggestions | `bank_statement_line`, `voucher_line` | `GET /api/bank/:id/suggest`, `POST /api/bank/statement/:sid/post` | `web/src/screens/banking.tsx` | `banksuggest` | In progress (75%) |
| [AI-06](#f-ai-06) Late-payer insights | `ledger` | `GET /api/insights/payers`, `PUT /api/insights/language/:ledger` | `web/src/screens/payinsights.tsx` | `payinsights` | In progress (75%) |
| [AI-07](#f-ai-07) Anomaly flags and cash forecast | `voucher`, `voucher_line` | `GET /api/insights/anomalies`, `GET /api/insights/cash-forecast` | `web/src/screens/insights.tsx` | `guard` | In progress (75%) |
| [AI-08](#f-ai-08) Supplier compliance score | `gstr2b`, `ims_action`, `voucher_item` | `GET /api/suppliers/scores`, `GET /api/suppliers/:id/score` | `web/src/screens/supplierscore.tsx`, `web/src/screens/voucher.tsx` | `supplierscore` | In progress (75%) |
| [AI-09](#f-ai-09) Pre-filing auditor | `compliance_done`, `einvoice`, `gstr2b`, `voucher_item` | `GET /api/gst/audit`, `POST /api/hsn/apply` | `web/src/screens/prefiling.tsx` | `prefiling` | In progress (75%) |
| [AI-10](#f-ai-10) HSN and GST rate finder | `item_tax` | `GET /api/hsn/suggest`, `GET /api/hsn/check` | `web/src/screens/gstchecks.tsx`, `web/src/screens/items.tsx` | `hsn` | In progress (75%) |
| [AI-11](#f-ai-11) Blocked-credit checker | `voucher_item`, `voucher_line` | `GET /api/itc/blocked`, `GET /api/itc/blocked-hint` | `web/src/screens/gstchecks.tsx`, `web/src/screens/items.tsx` | `blocked` | In progress (75%) |
| [AI-12](#f-ai-12) Compliance radar | `company_setting`, `einvoice`, `ewaybill`, `tds_entry` | `GET /api/radar` | `web/src/screens/Shell.tsx`, `web/src/screens/radar.tsx` | `radar` | In progress (75%) |
| [AI-13](#f-ai-13) Margin guard | `item`, `stock_move` | `POST /api/invoices/preview`, `GET /api/margin/report` | `web/src/screens/invoice.tsx`, `web/src/screens/items.tsx`, `web/src/screens/marginguard.tsx` | `margin` | In progress (75%) |
| [AI-14](#f-ai-14) Voice and WhatsApp billing in Indian languages | `ai_draft` | `POST /api/ai/invoice` | `web/src/screens/ai.tsx` | `ai: typed or spoken` | In progress (75%) |
| [AI-15](#f-ai-15) Paper-book digitiser | `ai_draft` | `POST /api/ai/books` | `web/src/screens/ai.tsx` | `ai: page of paper books` | In progress (75%) |
| [AI-16](#f-ai-16) Collection coach | `ledger` | `GET /api/insights/coach` | `web/src/screens/payinsights.tsx` | `payinsights` | In progress (75%) |
| [AI-17](#f-ai-17) Festival-aware reorder | `season_event` | `GET /api/reorder/forecast`, `POST /api/reorder/forecast/po`, `GET /api/season-events`, `POST /api/season-events` | `web/src/screens/festreorder.tsx` | `festreorder` | In progress (75%) |
| [AI-18](#f-ai-18) Fraud and error guard | `audit_log` | `GET /api/insights/guard` | `web/src/screens/insights.tsx` | `guard` | In progress (75%) |
| [AI-19](#f-ai-19) Ask in your language | `ai_question` | `POST /api/ai/ask` | `web/src/screens/ai.tsx` | `ai: question` | In progress (75%) |
| [AI-20](#f-ai-20) GST notice assistant | `gst_notice_draft`, `gst_notice_paper` | `POST /api/gst/notice-ai/read`, `POST /api/gst/notice-ai/papers/:id/log`, `GET /api/gst/notice-ai/:id`, `POST /api/gst/notice-ai/:id/draft`, `PUT /api/gst/notice-ai/drafts/:id`, `POST /api/gst/notice-ai/drafts/:id/filed` | `web/src/screens/noticeai.tsx` | `notice.ai` | In progress (75%) |
| [AI-21](#f-ai-21) Close-the-month agent | `month_close` | `GET /api/close/:month`, `POST /api/close/:month/run`, `POST /api/close/:month/do`, `POST /api/close/:month/close`, `POST /api/close/:month/memo` | `web/src/screens/closemonth.tsx` | `close.month` | In progress (75%) |
| [AI-22](#f-ai-22) Loan-ready pack | `voucher`, `ledger`, `bank_statement_line` | `GET /api/loan-pack`, `POST /api/loan-pack/note` | `web/src/screens/loanpack.tsx` | `loan.pack` | In progress (75%) |
| [AI-23](#f-ai-23) Peer benchmarks | `benchmark_consent`, `benchmark_pool` | `GET /api/benchmarks`, `POST /api/benchmarks/consent`, `POST /api/benchmarks/explain` | `web/src/screens/benchmarks.tsx` | `bench` (2 pass) | Built |

<a id="t-apps"></a>

# 19 Apps and links

From `shared/apps.ts`. Each app is served at `/app/<key>/` with its own manifest and icon (`server/src/routes/apps.ts`).

| Key | App | Kind | Opens | Demo sign-in |
|---|---|---|---|---|
| `owner` | Numera Owner | phone | — | owner@numera.ai |
| `accountant` | Numera Accounts | phone | phone tabs: home, approve, add, ask, me | accounts@numera.ai |
| `salesman` | Numera Sales | phone | phone tabs: home, beat, leads, approve, me | sales@numera.ai |
| `store` | Numera Store | phone | phone tabs: home, stock, hire, approve, me | store@numera.ai |
| `employee` | Numera Me | phone | phone tabs: home, approve, me | employee@numera.ai |
| `gate` | Numera Gate | phone | phone tabs: home, gate, me | gate@numera.ai |
| `driver` | Numera Driver | phone | phone tabs: home, drive, me | driver@numera.ai |
| `erp` | Numera ERP | web | #/home | owner@numera.ai |
| `accounting` | Numera Accounting | module | top menu: Accounting | accounts@numera.ai |
| `finance` | Numera Finance | module | top menu: Finance | accounts@numera.ai |
| `sales` | Numera Sales Office | module | top menu: Sales | sales@numera.ai |
| `purchase` | Numera Purchase | module | top menu: Purchase | purchase@numera.ai |
| `vendors` | Numera Vendors | module | top menu: Vendors | purchase@numera.ai |
| `helpdesk` | Numera Helpdesk | module | top menu: Helpdesk | helpdesk@numera.ai |
| `marketing` | Numera Marketing | module | top menu: Marketing | marketing@numera.ai |
| `rental` | Numera Rental | module | top menu: Rental | store@numera.ai |
| `inventory` | Numera Inventory | module | top menu: Inventory | store@numera.ai |
| `ecommerce` | Numera eCommerce | module | top menu: eCommerce | ecommerce@numera.ai |
| `fleet` | Numera Fleet | module | top menu: Fleet | fleet@numera.ai |
| `plm` | Numera PLM | module | top menu: Production | store@numera.ai |
| `esg` | Numera ESG | module | top menu: ESG | esg@numera.ai |
| `appointments` | Numera Appointments | module | top menu: Sales | sales@numera.ai |
| `staffplan` | Numera Staff Planning | module | top menu: HRMS | hrms@numera.ai |
| `tenders` | Numera Tenders | module | top menu: Tenders | tenders@numera.ai |
| `compliance` | Numera Compliance | module | top menu: Compliance | compliance@numera.ai |
| `production` | Numera Production | module | top menu: Production | store@numera.ai |
| `hrms` | Numera HRMS | module | top menu: HRMS | hrms@numera.ai |
| `reports` | Numera Reports | module | top menu: Reports | auditor@numera.ai |
| `console` | Numera Console | web | #/console | owner@numera.ai |
| `supplier` | Numera Supplier Portal | portal | #/vendor | supplier@numera.ai |
| `customer` | Numera Customer Portal | portal | #/customer | customer@numera.ai |

<a id="t-ops"></a>

# 20 Operations

## 20.1 Migrations

175 files in `db/migrations`, applied once each in name order by `npm run db:migrate` (`db/migrator.ts`, recorded in `schema_migrations`), then the seeds in `db/seed` (safe to re-run). Never edit an applied file; add a new one in your range (0.9).

| Range | For | Files |
|---|---|---|
| 1–149 | Core | `001_platform.sql`, `002_reference.sql`, `003_accounting.sql`, `004_items.sql`, `005_company_setup.sql`, `006_auth.sql`, `007_voucher_fixes.sql`, `008_audit_actions.sql`, `009_setting_user_fk.sql`, `010_lock_trigger.sql`, `011_bank.sql`, `012_line_lock_bank_date.sql`, `013_msme.sql`, `014_series_per_year.sql`, `015_number_unique_per_year.sql`, `016_multi_currency.sql`, `017_reminders.sql`, `018_bill_fx.sql`, `019_stock.sql`, `020_orders.sql`, `021_audit_order_actions.sql`, `022_trade_doc_user_fk.sql`, `023_trade_doc_deferred_fk.sql`, `024_stock_transfer.sql`, `025_stock_count_reorder.sql`, `026_price_lists_schemes.sql`, `027_batches.sql`, `028_serials.sql`, `029_stock_journal.sql`, `030_landed_cost.sql`, `031_bill_charges.sql`, `032_recurring.sql`, `033_settings_edit.sql`, `034_promises.sql`, `035_rejections.sql`, `036_manufacturing.sql`, `037_manufacturing_fk.sql`, `038_gst_settings.sql`, `039_gst_setoff.sql`, `040_gstr2b.sql`, `041_itc_type.sql`, `042_reverse_charge.sql`, `043_composition.sql`, `044_qrmp.sql`, `045_ims.sql`, `046_einvoice.sql`, `047_einv_setting.sql`, `048_ewaybill.sql`, `049_gst_notice.sql`, `050_tds.sql`, `051_tds_cert_base.sql`, `052_tds_challan.sql`, `053_compliance.sql`, `054_alert_snooze.sql`, `055_report_view.sql`, `056_import_run.sql`, `057_company_backup.sql`, `058_radar_settings.sql`, `059_margin_guard.sql`, `060_interest.sql`, `061_budget.sql`, `062_recurring_journal.sql`, `063_voucher_template.sql`, `064_job_costing.sql`, `065_salesman.sql`, `066_salesman_fk.sql`, `067_bill_of_entry.sql`, `068_kits.sql`, `069_kit_fk.sql`, `070_crm.sql`, `071_crm_users.sql`, `072_projects.sql`, `073_project_fks.sql`, `074_wip.sql`, `075_quality.sql`, `076_jobwork.sql`, `077_pos.sql`, `078_approvals.sql`, `079_custom_fields.sql`, `080_inventory_only.sql`, `081_season_events.sql`, `082_epayments.sql`, `083_visitors.sql`, `084_portal.sql`, `085_dsc.sql`, `086_ai.sql`, `087_sync.sql`, `088_hr.sql`, `089_payroll.sql`, `090_payroll_statutory.sql`, `091_salary_tds.sql`, `092_loans_gratuity_nps.sql`, `093_expense_claims.sql`, `094_fixed_assets.sql`, `095_report_builder.sql`, `096_open_api.sql`, `097_addons_invites.sql`, `098_vendor_portal.sql`, `099_notice_assistant.sql` |
| 150–199 | Build | `150_month_close.sql`, `151_benchmarks.sql`, `152_hrms.sql`, `153_hrms_users.sql`, `154_treasury.sql`, `155_exim.sql`, `155a_exim_receipts.sql`, `156_maintenance.sql`, `157_costing.sql`, `158_sourcing.sql`, `159_internal_audit.sql`, `160_service.sql`, `161_logistics.sql`, `162_warehouse.sql`, `163_secretarial.sql`, `164_documents.sql`, `165_shopfloor.sql`, `166_capex.sql`, `167_dealers.sql`, `168_vendor_logins.sql`, `169_dealer_more.sql`, `170_crm_more.sql`, `171_hrms_more.sql`, `172_late_rule.sql` |
| 200–249 | Misc | `200_ca_review.sql` |
| 250–299 | Phone | `250_phone_app.sql` |
| 300–349 | Sales | `300_invoice_mail.sql`, `301_print_templates.sql` |
| 400–449 | Six features | `400_migration.sql`, `401_approvals_more.sql`, `402_msme_tracker.sql`, `403_travel.sql`, `404_van_sales.sql`, `405_audit_trail.sql` |
| 450–499 | Vendors | `450_supplier_onboarding.sql`, `451_supplier_compliance.sql`, `452_supplier_invoices.sql`, `453_three_way_match.sql`, `454_tenders.sql`, `455_eauctions.sql`, `456_payment_runs.sql`, `457_early_payment.sql`, `458_supplier_performance.sql` |
| 500–549 | Users and access | `500_user_access.sql` |
| 600–649 | Marketing | `600_marketing_audience.sql`, `601_marketing_campaigns.sql`, `602_marketing_surveys_forms.sql` |
| 650–699 | Fleet | `650_fleet.sql` |
| 700–749 | Rental | `700_rental.sql`, `701_rental_moves.sql`, `702_rental_late_fee.sql`, `703_rental_requests.sql` |
| 800–849 | Subscriptions | `800_subscriptions.sql`, `801_subscriptions_2.sql`, `802_subscriptions_portal.sql` |
| 850–899 | Helpdesk and timesheets | `850_helpdesk.sql`, `851_helpdesk_portal_kb.sql`, `852_helpdesk_csat.sql`, `853_helpdesk_plans.sql`, `854_timesheets.sql` |
| 900–949 | Console | `900_console.sql` |
| 1000–1049 | eCommerce | `1000_ecommerce.sql` |
| 1050–1099 | ESG | `1050_esg.sql` |
| 1100–1149 | PLM | `1100_plm.sql` |
| 1150–1199 | Customer portal | `1150_customer_portal.sql` |
| 1200–1249 | WhatsApp | `1200_whatsapp.sql` |
| 1250–1299 | Tenders | `1250_tenders.sql` |
| 1300–1349 | Licences | `1300_licences.sql` |
| 1350–1399 | Labour | `1350_labour.sql` |
| 1400–1449 | Appointments and staff planning | `1400_appointments_planning.sql` |
| 1450– | Later | `1450_bank_feeds_upi.sql`, `1500_treds.sql`, `1550_loans_subsidies.sql`, `1600_party_addresses.sql`, `1601_mail_statement_receipt.sql`, `1650_company_iec.sql` |

## 20.2 Tests and checks

`npm test` runs `tests/*.test.ts` with `node --test` against the database in `DATABASE_URL` and saves `progress/out/tests.json`. Last run: 27 of 30 pass.

Failing in the last run: `dms15.backup: restore as copy works with a dealer application link`, `inv.sales: same-state sale splits CGST and SGST, other-state sale takes IGST; total rounds to the rupee`, `split: refused before the year is closed; then the new company carries balances, bills and stock and shows the same figures`.

Other checks: `npm run typecheck` (server and screens), `scripts/keys-check.mjs`, `menu-keys-check.mjs` and `enter-check.mjs` (keyboard on every screen), `npm run screens:number` (screen numbers), the Build Progress screen BP01 (theme file only, evidence per feature).

Tests by prefix: `bench` 2 · `dms15` 5 · `esg01` 2 · `esg02` 2 · `esg03` 1 · `esg04` 1 · `esg05` 1 · `esg06` 1 · `esg07` 1 · `esg08` 1 · `esg09` 2 · `esg10` 1 · `fx` 3 · `inv` 6 · `split` 1.

## 20.3 Progress and documents

`progress/features.json` lists every feature and its evidence; `server/src/progress.ts` checks it against the live database, routes, screens, tests, specs and `progress/reviews.json`. `npm run progress:snapshot` writes the one-file progress page, `npm run features:xlsx` the features Excel, `npm run apps:xlsx` the apps Excel and `npm run docs` these documents.

