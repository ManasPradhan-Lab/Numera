# Marketing module (MKT-01..10)

Email, SMS and WhatsApp campaigns, automation journeys, surveys and sign-up forms, for Indian rules (DPDP consent, TRAI DLT and quiet hours, WhatsApp approved templates).
Benchmark: project files `numera/marketing/Numera marketing benchmark.xlsx` (63 features vs Zoho Campaigns, Mailchimp, Odoo, HubSpot, Interakt, WATI, MSG91, SurveyMonkey).

## Code layout (sellable alone, in bundles or in the full ERP)
- `server/src/mkt/` only: `index.ts` (one register call, public routes list), `common.ts` (rules: phones, consent, quiet hours, caps), `sources.ts` (**the only file reading other modules**: CRM leads and contacts, ledgers, sales vouchers; a standalone edition replaces it), `audience.ts`, `templates.ts`, `providers.ts`, `public.ts`, `sender.ts` (consent checks, composing, the send queue), `campaigns.ts`, `journeys.ts`, `surveys.ts`, `forms.ts`, `dashboard.ts`.
- Background work: `runMktJobs()` in `index.ts` runs every minute when the server starts with the scheduler (scheduled campaigns, journey triggers and steps, A/B winners, send queue in batches of 300).
- Tables `mkt_*` (migrations 600-649). Screens `web/src/screens/marketing.tsx`, top menu Marketing.
- Module key `marketing` in `shared/modules.ts`: API `/api/mkt` is gated by the Console; public `/api/mkt-pub/*` and scheduler jobs check `moduleOn(db, c, 'marketing')` themselves. CRM parts check `moduleOn(db, c, 'crm')`.
- No paid service is used unless a company sets up its own provider account; test mode is the default.

## Features
| ID | Feature | Screens |
|---|---|---|
| MKT-01 | Audience: contacts, lists, segments | MKA1, MKL1 |
| MKT-02 | Consent and compliance | MKX1, MKG1, UNS1 |
| MKT-03 | Templates | MKT1 |
| MKT-04 | Sending services | MKP1, MKM1 |
| MKT-05 | Campaigns | MKC1 |
| MKT-06 | Tracking and attribution | MKC1 (Results) |
| MKT-07 | Journeys | MKJ1 |
| MKT-08 | Surveys and NPS | MKV1, MSV1 (public) |
| MKT-09 | Sign-up forms | MKF1, MSF1 and MSC1 (public) |
| MKT-10 | Marketing dashboard | MKD1 |
