# Numera — Releases

What reached `main`, newest first, from the git history (merged pull requests and direct commits). Every change on `main` reaches the Mac at the next double-click of `Start Numera.command`. Last made: 15-Dec-2026.

## 15-Dec-2026

- **PR 69** · Print formats check: export/SEZ IGST, trade docs in print templates, invoice PDF parity, voucher print VP01 (`4307d5c`)
- **PR 68** · Docs page search description; refresh docs (`296ff2b`)

## 14-Dec-2026

- **PR 67** · Numera documentation set like Medora's (`2212993`)

## 12-Dec-2026

- **PR 66** · Online demo on GitHub Pages: the real app's screens with sample books (`d6e468a`)
- **PR 65** · Remove online hosting (DigitalOcean, Render); Numera runs on the Mac only (`5997b57`)

## 08-Dec-2026

- **PR 64** · appointments and staff planning (APT-01..06, STP-01..05) (`84e3ec6`)
- **PR 63** · labour law compliance (Compliance menu) (`f22f56b`)
- UX-54: timesheet approvals and utilisation show a plain note to non-approvers (`210cb88`)
- **PR 62** · BUG-103: move demo sign-ins off the public default password (`760c29f`)
- **PR 61** · Government tenders module (GeM, CPPP, EMD/PBG, CRAC) (`0121838`)
- **PR 60** · Round 19 regression fixes (BUG-99..102, UX-53) (`9605308`)
- **PR 59** · Licences and renewals tracker (LIC-01..08) in a new Compliance menu (`dbc61aa`)
- **PR 58** · Launch pad home with app tiles (option A) (`bf03868`)
- **PR 57** · BUG-98: run migrations by number (fresh DB fails at 1200_whatsapp) (`eb372d9`)
- **PR 56** · WhatsApp Business API module (WA-01..10) (`295b292`)
- **PR 53** · eCommerce sync: marketplace orders, stock, returns, payouts and TCS into the books (ECM-01..10) (`d15a07b`)
- **PR 55** · PLM: parts, BOM revisions, drawings, engineering change orders with approvals and impact (`50eed8f`)
- **PR 54** · ESG and BRSR reporting (ESG-01..10) (`7470495`)
- **PR 52** · Customer portal: sign-in, invoices, pay online, quotes, Form 16A, disputes (CPT-01..08) (`b35ba37`)
- **PR 51** · Marketing: surveys and NPS, sign-up forms, dashboard (MKT-08..10) (`77ba5a5`)
- **PR 50** · One link per app, and demo sign-ins per job and module (`d5c944d`)
- **PR 49** · Timesheets: weekly grid with timers, approvals, utilisation (TSH-01..03) (`0a931f1`)
- **PR 48** · Marketing: campaigns, tracking and results, journeys (MKT-05..07) (`247180e`)
- **PR 47** · Rental: booking page, customer portal hires, hire requests, phone Hire tab (RNT-08) (`cc4667d`)
- **PR 46** · Helpdesk: support plans and billing of ticket time (HDK-07) (`769c679`)
- **PR 45** · Fleet management FLT-01..10: vehicles, drivers, renewals, fuel, trips, service, tyres, costs, driver phone tab (`e0acc6e`)
- **PR 44** · Rental: dashboard, on-rent register, utilisation and ROI (RNT-07) (`18d3a03`)
- **PR 40** · Helpdesk: satisfaction ratings and Helpdesk Reports (HDK-06) (`7b4553d`)
- **PR 43** · Rental: security deposits and rent billing with GST (RNT-05, RNT-06) (`9c60e95`)
- **PR 42** · Marketing MKT-01..04: audience, consent, templates, sending services (`eadc540`)
- **PR 41** · Rental menu: Hindi names (fixes lang.menu test) (`60058ed`)
- **PR 39** · Subscriptions SUB-09..10: customer self-service, sign-up pages, MRR and churn analytics (`93fa0d8`)
- **PR 38** · Rental: deliveries to site, returns and inspection (RNT-03, RNT-04) (`91a499e`)
- **PR 37** · Rental: items, units, rates, quotes, bookings and availability (RNT-01, RNT-02) (`6be3a49`)
- **PR 36** · Subscriptions SUB-05..08: usage billing, renewals, mandates and dunning, revenue recognition (`f4c4caf`)
- **PR 35** · Helpdesk: help centre, e-mail/WhatsApp intake, knowledge base (HDK-04/05) (`cbf140d`)
- **PR 31** · Console: multi-tenant admin, module activation, subscriptions, trials, demos (`7a8fdd8`)
- **PR 34** · SUB-01..04 Subscriptions and recurring billing (`904c01c`)
- **PR 33** · Helpdesk HDK-01..03: tickets, SLA on working hours, assignment, rules, canned replies (`da01df3`)
- **PR 32** · USR-01..05 Users, permission profiles, external users, sessions, access review (`bb028af`)
- **PR 30** · VMS-10 Payables dashboard (`4d1789d`)
- **PR 29** · VMS-09 Supplier performance (`0afddf1`)
- **PR 28** · VMS-08 Early-payment discounts (`7cbba97`)
- **PR 27** · Round 18 fixes: BUG-97, UX-51/52 (`d0ef5a0`)
- **PR 26** · VMS-07 Payment runs (`0a24dd6`)

## 07-Dec-2026

- CA review packs: 22 more checks tied to features (`f3a95fd`)
- Fix merged progress log (`a5cd423`)
- Merge main (`15dafff`)
- UX-37..45 closed; phone HR screens; pick list cancel rule refined (picked or dispatched only) (`70c4665`)
- of https://github.com/ManasPradhan-Lab/numera (`acc5f2a`)
- UX-41 drawing power: customer advances off debtors, creditors for goods only; UX-42 bill on a pick list cannot be cancelled; UX-43/44 MCA filings only from the calendar and not before their event (`2fa059d`)
- UX-37 night-shift punch count, UX-38 HRMS breadcrumbs, UX-39 late-coming rule (172_late_rule.sql), UX-45 closed capex project's CWIP ledger takes no entries (`da46564`)
- Merge main; phone HR screens (`dd95919`)
- Phone app: attendance corrections (ask, manager approves), letters, items with me, training and skills, resign and withdraw (HR-13..16) (`5c7c4a0`)
- Merge HR-12..17 deeper HRMS into main (`13e9d72`)

## 08-Dec-2026

- **PR 19** · HR-31 Travel and expense: trips, advances, allowances, claims into payroll (`cb0aaec`)
- **PR 18** · VMS-03 Supplier invoice integration (PO flip, e-invoice import, booking) (`bd2098f`)

## 07-Dec-2026

- **PR 17** · Fix broken progress/features.json on main (`f8db89d`)
- **PR 15** · MSME 45-day tracker and 43B(h) disallowance (PUR-21) (`5a6ca75`)
- **PR 16** · Round 16 CRM fixes: BUG-88..91, UX-49 (`ae3cbcf`)
- **PR 14** · Supplier compliance and risk (VMS-02) (`40b6c3d`)
- **PR 11** · Vendors menu and supplier onboarding (VMS-01) (`38135d7`)
- **PR 12** · Merge pull request #12 from ManasPradhan-Lab/claude/project-thread-xf41th (`b1448a0`)

