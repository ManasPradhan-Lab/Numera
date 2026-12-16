# Numera — Configuration

Everything needed to find, run and configure Numera: links, the machine, databases, environment settings, application settings and where each secret lives. Made from the code by `npm run docs`; last made: 16-Dec-2026, from `main` at 425fecc5 (2026-12-16).

# 1 Links

## 1.1 The apps (on the Mac)

| App | Link | Demo sign-in |
|---|---|---|
| Numera (everything) | http://localhost:4310 | demo@numera.local (password in `.env`) |
| Numera Owner | http://localhost:4310/app/owner/ | owner@numera.ai |
| Numera Accounts | http://localhost:4310/app/accountant/ | accounts@numera.ai |
| Numera Sales | http://localhost:4310/app/salesman/ | sales@numera.ai |
| Numera Store | http://localhost:4310/app/store/ | store@numera.ai |
| Numera Me | http://localhost:4310/app/employee/ | employee@numera.ai |
| Numera Gate | http://localhost:4310/app/gate/ | gate@numera.ai |
| Numera Driver | http://localhost:4310/app/driver/ | driver@numera.ai |
| Numera ERP | http://localhost:4310/app/erp/ | owner@numera.ai |
| Numera Accounting | http://localhost:4310/app/accounting/ | accounts@numera.ai |
| Numera Finance | http://localhost:4310/app/finance/ | accounts@numera.ai |
| Numera Sales Office | http://localhost:4310/app/sales/ | sales@numera.ai |
| Numera Purchase | http://localhost:4310/app/purchase/ | purchase@numera.ai |
| Numera Vendors | http://localhost:4310/app/vendors/ | purchase@numera.ai |
| Numera Helpdesk | http://localhost:4310/app/helpdesk/ | helpdesk@numera.ai |
| Numera Marketing | http://localhost:4310/app/marketing/ | marketing@numera.ai |
| Numera Rental | http://localhost:4310/app/rental/ | store@numera.ai |
| Numera Inventory | http://localhost:4310/app/inventory/ | store@numera.ai |
| Numera eCommerce | http://localhost:4310/app/ecommerce/ | ecommerce@numera.ai |
| Numera Fleet | http://localhost:4310/app/fleet/ | fleet@numera.ai |
| Numera PLM | http://localhost:4310/app/plm/ | store@numera.ai |
| Numera ESG | http://localhost:4310/app/esg/ | esg@numera.ai |
| Numera Appointments | http://localhost:4310/app/appointments/ | sales@numera.ai |
| Numera Staff Planning | http://localhost:4310/app/staffplan/ | hrms@numera.ai |
| Numera Tenders | http://localhost:4310/app/tenders/ | tenders@numera.ai |
| Numera Compliance | http://localhost:4310/app/compliance/ | compliance@numera.ai |
| Numera Production | http://localhost:4310/app/production/ | store@numera.ai |
| Numera HRMS | http://localhost:4310/app/hrms/ | hrms@numera.ai |
| Numera Reports | http://localhost:4310/app/reports/ | auditor@numera.ai |
| Numera Console | http://localhost:4310/app/console/ | owner@numera.ai |
| Numera Supplier Portal | http://localhost:4310/app/supplier/ | supplier@numera.ai |
| Numera Customer Portal | http://localhost:4310/app/customer/ | customer@numera.ai |

Phone app: http://localhost:4310/#/m · Build progress: http://localhost:4310/#/progress (BP01) · Console: http://localhost:4310/#/console.

## 1.2 Documents and tracking

| What | Where |
|---|---|
| Code | https://github.com/ManasPradhan-Lab/Numera (public), real app in `app/` |
| Online demo (sample books, nothing saved) | https://manaspradhan-lab.github.io/Numera/ and /mobile/ |
| These documents | `app/docs/*.md`, the docs page `app/docs/site/numera-docs.html`; copy in `Smart Accounting/Numera documentation/` |
| Feature specs | `app/docs/specs/<ID>.md` (one per feature) |
| Module notes | `app/docs/<module>.md` |
| Screen numbers | `app/docs/screen-numbers.md`, `.csv` |
| Features Excel | `Smart Accounting/Numera features.xlsx` (`npm run features:xlsx`) |
| Apps and links Excel | `Smart Accounting/Numera apps and links.xlsx` (`npm run apps:xlsx`) |
| Benchmarks | `Smart Accounting/Numera <module> benchmark.xlsx` |
| Demo videos | `Smart Accounting/Numera demo videos/` |

# 2 The machine

| What | Where |
|---|---|
| Computer | Manas's MacBook Air (Apple silicon) |
| The app's copy | `~/Numera-local` (a git clone of `ManasPradhan-Lab/Numera`, kept outside iCloud) |
| Start it | Double-click `Smart Accounting/Numera web app/Start Numera.command`: `git pull`, `npm install`, `npm run db:migrate`, then `scripts/start-mac.sh` (restarts the server) |
| First-time setup | `app/scripts/setup-mac.sh`: installs Node and PostgreSQL (Homebrew), creates the database, runs the tests, starts the app |
| Address | http://localhost:4310 (API and screens on one port, `API_PORT`) |
| Database server | Homebrew PostgreSQL 17 on port 5432 |
| Node | Node 22 or later (26 on the Mac) |
| Settings file | `~/Numera-local/app/.env` (never committed; template `app/.env.example`) |
| Outputs folder | `iCloud Drive/Work/Smart Accounting` (feature Excel, apps Excel, benchmarks, demo videos, these documents) |

Online hosting (Render, DigitalOcean) was tried on 7-Dec and removed on 12-Dec-2026 (PR 65): Numera runs on the Mac only.

# 3 Databases

| Database | What | Where |
|---|---|---|
| `numera` | The live books (demo company and real companies) | Homebrew PostgreSQL on the Mac, `DATABASE_URL` |
| Desktop edition | Each desktop install has its own embedded PostgreSQL | `NUMERA_DATA` |

Now: PostgreSQL 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1), 65 MB, 504 tables, 98 functions, 10 triggers, 175 migrations applied. Tables and links: `docs/ER.md`. Seeds: `01_reference.sql`, `02_demo.sql`. Backups: Settings › Backup (`scripts/backup-db.sh`).

# 4 Environment settings

Set in `app/.env` on the Mac (template `.env.example`). Read by the code:

| Setting | What it does | Default |
|---|---|---|
| `ANTHROPIC_API_KEY` | Key for AI features (Ask, reading paper books, notice replies, voice invoices) | — (AI features say "not set up") |
| `ANTHROPIC_AUTH_TOKEN` | Alternative to ANTHROPIC_API_KEY | — |
| `API_PORT` | Port the server listens on (screens and API together) | 4310 |
| `APPDATA` | Windows user data folder (desktop edition) | system |
| `APPS_XLSX_OUT` | npm run apps:xlsx also writes the Excel here | — |
| `APP_URL` | Address used in links that leave the app (WhatsApp, booking and helpdesk links) | the address of the request |
| `ASK_DEBUG` | Print Ask Numera search and embedding errors to the server log | — |
| `CONSOLE_ADMINS` | Comma-separated e-mails made Console staff by db:migrate (OWNER_EMAIL is added too) | — |
| `DATABASE_URL` | The PostgreSQL database the server, migrations, tests and scripts use | postgresql://numera:numera_dev@localhost:5432/numera |
| `DEMO_PASSWORD` | Sets the password of demo@numera.local once, while it has none | — |
| `DEMO_USERS` | off = do not add the demo sign-ins per app | on |
| `DEMO_USERS_PASSWORD` | Password of the demo sign-ins per app (owner@, accounts@ ... @numera.ai) | public default (change it) |
| `DOCS_OUT` | npm run docs also writes the documents here | — |
| `FEATURES_XLSX_OUT` | npm run features:xlsx also writes the Excel here | — |
| `HOST` | Address to listen on | 127.0.0.1 (0.0.0.0 when PORT is set) |
| `LOCAL_AI_KEY` | Key for LOCAL_AI_URL when it needs one | — |
| `LOCAL_AI_MODEL` | Model on LOCAL_AI_URL that writes Ask Numera answers (e.g. qwen2.5:7b) | — |
| `LOCAL_AI_URL` | Address of a free OpenAI-compatible AI server for Ask Numera (Ollama: http://localhost:11434/v1); companies can also set services on AIK1 AI Services | — (Ask Numera searches only) |
| `LOCAL_EMBED_MODEL` | Model on LOCAL_AI_URL for Ask Numera search by meaning (e.g. nomic-embed-text) | — (search by words only) |
| `LOCAL_URL` | Base for links in the apps Excel, the Pages recorder and the sample-books seeder | http://localhost:4310 |
| `NODE_ENV` | production = secure cookies, cached app pages, no test codes shown, db:reset refused | development |
| `NUMERA_AI_MODEL` | Claude model used by the AI features | claude-opus-5-5 |
| `NUMERA_DATA` | Desktop edition: where the local database and files are kept | the user data folder |
| `NUMERA_MAIL_ALLOW_PRIVATE` | 1 = allow SMTP servers on private addresses (testing only) | off |
| `NUMERA_ROOT` | Folder of the app (scripts and the desktop edition) | the app folder |
| `NUMERA_WEBHOOK_ALLOW_PRIVATE` | 1 = allow webhooks to private addresses (testing only) | off |
| `OWNER_EMAIL` | Adds your own owner sign-in with the demo company and roles (with OWNER_PASSWORD) | — |
| `OWNER_NAME` | Name for OWNER_EMAIL | Owner |
| `OWNER_PASSWORD` | Password for OWNER_EMAIL (10+ characters, letters and numbers); used once | — |
| `PAGES_PASSWORD` | Password for PAGES_USER | — |
| `PAGES_USER` | Demo sign-in used while recording the GitHub Pages demo | — |
| `PORT` | When set (hosts), the server listens on this port on 0.0.0.0 instead of API_PORT | — |
| `PUBLIC_URL` | Address used in marketing mail links and booking links when APP_URL is not set | http://localhost:4310 |
| `PUSH_CONTACT` | Contact sent with web push messages | the Pages demo address |
| `SESSION_SECRET` | Secret that signs links and keys (booking links, payment test hooks, signing keys, benchmark sharing); any long random string | numera-local (set your own) |
| `VOYAGE_API_KEY` | Voyage AI key for Ask Numera search by meaning | — |
| `VOYAGE_MODEL` | Voyage embedding model | voyage-4-lite |
| `XDG_DATA_HOME` | Linux user data folder (desktop edition) | system |

# 5 Application settings

Defaults in `setting_default` (seeded); each company changes them in Settings. 65 settings:

## AI

| Key | Setting | Default | Help |
|---|---|---|---|
| `ai.auto_post` | Post bills from trusted suppliers automatically | `true` | Turn off to review every AI-read bill |
| `ai.monthly_tokens` | Monthly AI limit (tokens) | `3000000` | AI features stop for the month when this many tokens are used; 0 = no limit |
| `ai.on` | AI helpers on | `true` | Bill scanning, invoice from a prompt, paper-book reading and questions about the books (uses the Claude API key in .env) |
| `ai.trust_after` | Trust a supplier after (bills) | `5` | After this many bills from a supplier were read and posted with no correction, their next AI-read bills post without review |
| `ask.answer` | Ask Numera answers with | `"auto"` | auto = the free local model when one is set up, else Claude when its key is set, else search only (free). claude and local force one; search never sends anything out |
| `ask.documents` | Read the Document Vault for Ask Numera | `true` | PDF, Word and Excel files in the vault are read into the search index (text only, kept in this database) |
| `ask.on` | Ask Numera on | `true` | The assistant on every screen (Alt Q). With no model set up it still finds the right passages, screens and documents at no cost |

## Accounting

| Key | Setting | Default | Help |
|---|---|---|---|
| `acc.allow_negative_cash` | Allow cash to go negative | `false` | Warns before saving a payment that takes cash below zero |
| `acc.bill_wise_default` | Bill-wise details for parties by default | `true` |  |
| `acc.closing_stock` | Closing stock values by date | `{}` | Used in Profit & Loss and Balance Sheet until item-wise inventory is in use, for example {"2027-03-31": 450000} |
| `acc.cost_centres_on` | Use cost centres | `false` |  |
| `acc.lock_date` | Lock books up to | `""` | Vouchers on or before this date cannot be added, changed or deleted |
| `acc.multi_currency_on` | Use foreign currency | `false` |  |
| `acc.optional_vouchers_on` | Allow optional and memo vouchers | `true` |  |
| `acc.overdue_interest` | Interest on overdue bills % a year | `0` | Charged to customers on bills past their due date (a customer can have its own rate). 0 = none |
| `acc.rbi_bank_rate` | RBI bank rate % | `6.25` | Interest to micro and small suppliers paid late is three times this, compounded monthly (MSMED Act section 16). 6.25% from 5 Dec 2026: change it when RBI does |

## Appearance

| Key | Setting | Default | Help |
|---|---|---|---|
| `ui.size` | Text size | `"normal"` | normal, large or compact |
| `ui.theme` | Screen theme | `"ink-blue"` | Fonts, colours and sizes come from css/theme.css |

## Approvals

| Key | Setting | Default | Help |
|---|---|---|---|
| `appr.escalate_hours` | Escalate after (hours) | `24` | An entry waiting longer than this is escalated: the owner is told on the phone and it is marked Escalated. 0 = never. |

## Backup

| Key | Setting | Default | Help |
|---|---|---|---|
| `backup.daily` | Daily automatic backup | `true` |  |
| `backup.retention_days` | Keep backups for days | `30` |  |

## GST

| Key | Setting | Default | Help |
|---|---|---|---|
| `gst.aato_peak` | Highest yearly turnover since 2017-18 ₹ | `0` | e-invoicing applies for good once any year from 2017-18 crossed ₹5 crore (all GSTINs on the PAN) |
| `gst.aato_prev` | Turnover of last year ₹ | `0` | Aggregate turnover of the last financial year for all GSTINs on the PAN, if these books do not have that year. Used for e-invoicing, the 30-day IRP rule, HSN digits and TDS on goods |
| `gst.b2cl_limit` | B2C large invoice limit ₹ | `100000` | Inter-state invoices to unregistered buyers above this go to GSTR-1 table 5 (₹1,00,000 from 1 Aug 2024) |
| `gst.composition_category` | Composition category | `"trader"` | Only for a composition dealer. Trader 1% of taxable turnover; manufacturer 1% of turnover; restaurant 5%; services under section 10(2A) 6% |
| `gst.einv_30day` | e-invoice within 30 days | `false` | On if turnover is ₹10 crore or more: the IRP refuses invoices more than 30 days old (from 1 April 2025) |
| `gst.einvoice_on` | e-Invoicing applicable | `false` |  |
| `gst.eway_limit` | e-way bill from value ₹ | `50000` | Consignment value (with tax) above which an e-way bill is needed: ₹50,000 inter-state; some states set a higher limit within the state |
| `gst.eway_on` | e-Way bills applicable | `false` |  |
| `gst.hsn_digits` | HSN digits to report | `"4"` | 4 if last year's turnover was up to ₹5 crore, 6 above (Notification 78/2020-CT) |
| `gst.on` | GST is applicable | `true` |  |
| `gst.round_off` | Round off invoice total | `"nearest_rupee"` |  |

## Gate

| Key | Setting | Default | Help |
|---|---|---|---|
| `dsk.overstay_hours` | Visitors in for more than (hours) | `8` | A visitor still inside after this many hours shows in alerts |

## General

| Key | Setting | Default | Help |
|---|---|---|---|
| `gen.date_format` | Date format | `"DD-MM-YYYY"` |  |
| `gen.decimals` | Decimals for amounts | `2` |  |
| `gen.number_format` | Number format | `"indian"` | Indian = 12,34,567.00 (lakh and crore) |

## Income Tax

| Key | Setting | Default | Help |
|---|---|---|---|
| `it.tax_audit` | Tax audit applies | `false` | On if the books need a tax audit (turnover above the limit): return due 31 October and the audit report by 30 September. Companies always file by 31 October |

## Inventory

| Key | Setting | Default | Help |
|---|---|---|---|
| `inv.allow_negative_stock` | Allow negative stock | `false` |  |
| `inv.batches_on` | Use batches and expiry | `false` |  |
| `inv.inventory_only` | Stock only, without accounts | `false` | Keep stock without accounts: goods receipts, delivery challans, transfers, stock journals and counts work; vouchers and invoices are refused |
| `inv.valuation_method` | Default stock valuation | `"weighted_average"` |  |

## Payables

| Key | Setting | Default | Help |
|---|---|---|---|
| `msme.alert_days` | MSME reminders (days before due) | `"7,3,1"` | Owner and accountant are told on the phone this many days before a micro or small supplier's bill reaches its due date (comma separated), and again when it is overdue. |

## Payroll

| Key | Setting | Default | Help |
|---|---|---|---|
| `hr.claim_receipt_above` | Receipt needed above (Rs) | `500` | A claim line above this amount needs a bill or receipt attached before it can be submitted |
| `hr.late_cut_days` | Days cut each time | `0.5` | Days of pay cut for each full set of late marks, for example 0.5 for half a day |
| `hr.late_every` | Late marks per cut (0 = off) | `0` | Every this many late days in a month (late beyond the shift's grace) cut pay; 0 means late coming does not cut pay |
| `hr.lwf` | Labour welfare fund | `{"27":{"ee":25,"er":75,"months":[6,12]},"29":{"ee":50,"er":100,"months":[12]}}` | By state: months deducted, employee and employer amount. Check the amounts with your state's current rules |
| `hr.pf_full_wages` | PF on full wages | `false` | false = PF on wages up to the ceiling (Rs 15,000; Rs 25,000 from 17 Sep 2026). true = employee and employer EPF on full wages (EPS stays on the ceiling) |
| `hr.pt_slabs` | Professional tax slabs (own) | `{}` | Only for a state Numera has no slabs for, or when a state changes them: {"33": [[21000,0],[30000,135],[999999999,180]]} = monthly gross up to, tax |

## Printing

| Key | Setting | Default | Help |
|---|---|---|---|
| `print.amount_in_words` | Show amount in words | `true` |  |
| `print.invoice_template` | Invoice layout | `"classic"` |  |
| `print.upi_qr` | UPI QR on sales invoices | `true` | Shown only when a UPI ID is set |

## Purchase

| Key | Setting | Default | Help |
|---|---|---|---|
| `pur.po_approval_limit` | Purchase orders needing approval above | `0` | Orders above this total wait for the owner to approve before goods can be received. 0 = no approval |

## Sales

| Key | Setting | Default | Help |
|---|---|---|---|
| `sales.below_margin` | Selling below cost or minimum margin | `"warn"` | warn = save with a warning, block = refuse (owner can allow), allow = no check |
| `sales.below_price_list` | Selling below the price list | `"warn"` | warn = save with a warning, block = refuse (owner can allow), allow = no check |
| `sales.credit_limit_check` | When a customer is over the credit limit | `"block"` | block = refuse (owner can override), warn = allow with a warning, off = no check |
| `sales.min_margin` | Minimum margin % | `0` | Margin on the selling price (before GST) below which a sale is flagged. 0 = flag only sales below cost. An item can have its own |
| `sales.upi_id` | UPI ID for payments | `""` | Printed as a UPI QR on sales invoices, with the amount filled in. Example: sharmatraders@okhdfcbank |
| `sales.upi_name` | Name shown for UPI payments | `""` | Blank: the company name |

## Security

| Key | Setting | Default | Help |
|---|---|---|---|
| `sec.lockout_after` | Lock user after failed sign-ins | `5` |  |
| `sec.password_min_length` | Minimum password length | `10` |  |
| `sec.session_timeout_min` | Sign out after idle minutes | `30` |  |

## System

| Key | Setting | Default | Help |
|---|---|---|---|
| `sys.backup_keep` | Automatic backups to keep | `7` | Numera makes one backup of the company each day and keeps this many (1 to 60). Backups you make yourself are kept until you remove them |

## TDS

| Key | Setting | Default | Help |
|---|---|---|---|
| `tds.goods_purchase` | TDS on purchase of goods (0.1%) | `false` | On if last year's turnover was above ₹10 crore: TDS on purchases from a seller above ₹50 lakh in the year |
| `tds.on` | Deduct TDS on bills | `true` | Work out TDS on purchase bills from the supplier's TDS nature |
| `tds.tan` | TAN | `""` | Tax deduction account number (e.g. PNES12345A): printed on certificates and the quarterly statements |

# 6 Where credentials live

No password, key or token is kept in the repository (it is public). Where each one lives:

| Secret | Where it lives |
|---|---|
| Database password | `DATABASE_URL` in `app/.env` on the Mac |
| Signing secret | `SESSION_SECRET` in `app/.env` (signs booking links, payment test hooks and keys) |
| Demo owner password | `DEMO_PASSWORD` in `app/.env` (used once, while the demo owner has none) |
| Your own sign-in | `OWNER_EMAIL`, `OWNER_PASSWORD` in `app/.env` (used once; a password changed in the app is kept) |
| Demo sign-ins per app | `DEMO_USERS_PASSWORD` in `app/.env` (else the public default; set it before showing anyone) |
| AI | `ANTHROPIC_API_KEY` (or `ANTHROPIC_AUTH_TOKEN`) in `app/.env` |
| Company SMTP (invoice mail, reminders) | Settings › Mail, stored per company in the database |
| WhatsApp Business API token | WhatsApp › Settings, stored per company in the database |
| e-Invoice / e-Way Bill (GSP) logins | Settings › Integrations, stored per company in the database (practice mode until a GSP is signed up) |
| Payment gateway keys (customer portal) | Customer Portal › Portal Settings, per company |
| Marketplace keys (eCommerce sync) | eCommerce › Channels, per company |
| Web push keys | Made by the server on first use (`push_vapid` table) |
| GitHub Pages demo | `PAGES_USER`, `PAGES_PASSWORD` only while recording the demo (a demo sign-in) |

# 7 Commands

Run in `app/`:

| Command | What it does |
|---|---|
| `npm run db:migrate` | Apply new migrations and seeds; add the demo, owner and per-app sign-ins |
| `npm run db:reset` | Drop everything and rebuild (development only) |
| `npm run dev` | Server and screens with live reload |
| `npm run build` | Build the screens |
| `npm run pages` | Record the GitHub Pages demo (needs a running server with sample books) |
| `npm run start` | Build the screens and start the server |
| `npm run test` | Run all tests; results go to the progress screen |
| `npm run progress` | Progress summary in the terminal |
| `npm run progress:snapshot` | One-file HTML copy of the progress screen |
| `npm run screens:number` | Renumber screens, tabs and boxes (docs/screen-numbers.md/.csv) |
| `npm run typecheck` | Type-check server and screens |
| `npm run desktop` | Run the desktop edition server |
| `npm run features:xlsx` | Write Numera features.xlsx |
| `npm run apps:icons` | Make the PNG icons of every app |
| `npm run apps:xlsx` | Write Numera apps and links.xlsx |
| `npm run docs` | Write these documents and the docs page |

Scripts: `scripts/setup-mac.sh` (first-time setup), `scripts/start-mac.sh` (restart on the Mac), `scripts/backup-db.sh` (database backup), `node pages/seed-demo.mjs` (sample books for the Pages demo).

