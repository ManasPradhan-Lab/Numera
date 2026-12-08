# Helpdesk and timesheets: work in progress (paused 8 Dec 2026 on Manas's request)
- Benchmark: project files numera/helpdesk/Numera helpdesk and timesheets benchmark.xlsx (script app/scripts/hd-benchmark.py). Numera 22% before vs Freshdesk 78, Zoho Desk 81, Zendesk 73, Odoo 81.
- Plan: HDK-01 tickets, HDK-02 SLA/hours, HDK-03 assignment/rules/canned, HDK-04 portal+e-mail/WhatsApp intake, HDK-05 knowledge base, HDK-06 CSAT+reports, HDK-07 entitlements/billing, TSH-01 grid+timers, TSH-02 approvals, TSH-03 utilisation.
- Written, NOT yet registered or tested: db/migrations/850_helpdesk.sql, server/src/helpdesk/hours.ts, server/src/helpdesk/desk.ts (HDK-01..03 API).
- Next: register in app.ts, add MODULE_DEFS entries (helpdesk, timesheets) per admin console's shared/modules.ts, gate scheduler with moduleOn(db, c, 'helpdesk') from server/src/lib/console.ts, tests hdk01..03, screen helpdesk.tsx (HDT1, HDS1, HDA1, HDC1), menu top "Helpdesk", features.json, specs, screen numbers, features xlsx.
- Migrations 850-899.
