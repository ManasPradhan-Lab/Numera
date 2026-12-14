Numera is smart accounting and compliance software for Indian businesses: one product that starts as a Tally-style
accounting and GST package for a small trader and grows, module by module, into a full ERP for a company of about
₹300 crore turnover. Every module can be sold on its own, in bundles, or as the full ERP; the parts a company has are
switched on and off from the Console (see the Console and Module activation sections).

**Who it is for.** Indian MSMEs of every kind (traders and distributors first, then services and manufacturing), their
accountants and CA firms, and larger companies that need HR, payroll, compliance, dealers, vendors, fleet, plant and
ESG in the same books. It must cover everything TallyPrime does, and the useful parts of Busy, Zoho, Odoo, SAP B1 and
Dynamics (feature grid: `Numera feature grid.xlsx`).

**How it is used.**

- **Office screens (web).** A classic layout with a modern look: top menu, left side panel, one work area. Every
  screen has a short code (for example `JV01` Journal Voucher, `GSTR-1` is `G101`) that can be typed in the search
  (Ctrl K). The style follows Medora's *Ink & Blue*; fonts, colours and sizes live in one file
  (`web/src/styles/theme.css`).
- **Keyboard first.** Executives work by keyboard: Tab, Enter, arrow keys and shortcuts work on every screen and are
  tested (`scripts/keys-check.mjs`, `menu-keys-check.mjs`, `enter-check.mjs`).
- **Phone app** (`#/m`). One phone app for every job (owner, accountant, salesman, store, employee, gate, driver),
  close to a native app: offline queue, push alerts, install to home screen.
- **One link per app** (`/app/<key>/`). Every app (7 phone apps, one per module, the full ERP, Console, Supplier and
  Customer portals) install separately, each with its own name, colour and icon.
- **Desktop.** An Electron edition keeps the data on the user's own computer (embedded PostgreSQL), with sync.
- **AI prepares, a person approves.** AI features (reading paper books, typed or spoken invoices, notice replies,
  HSN finder, pre-filing audit, Ask) never post on their own.

**Where it runs.** On the owner's Mac only (`http://localhost:4310`), started from `Start Numera.command`. Online
hosting was dropped on 12-Dec-2026. A read-only online demo of the real screens with sample books is on GitHub Pages
(see Configuration › Links).

**How progress is measured.** Every feature in `progress/features.json` has a written spec (`docs/specs/<ID>.md`)
and evidence: its tables in the database, its API routes, its screen and its tests. A step counts only when the
app proves it (spec 10, database 20, API 20, screen 25, tests 15, CA review 10). "Built" in these documents means
every step except the CA review is proven; "Done" means a CA has also signed it off.

**Screen numbers.** Every screen, tab and box carries a number for manual testing (`docs/screen-numbers.md`,
`npm run screens:number`).
