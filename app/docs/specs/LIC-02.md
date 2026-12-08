# LIC-02 Expiry status, reminders, escalation, calendar and alerts (Compliance › Licences and Renewals: LID1 Licence Dashboard, LIT1, Accounting › Tax Compliance CAL1)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Komrisk, TeamLease RegTech (RegTrack), Legasis, Zoho Creator licence apps and TallyPrime (see "Numera licence tracker benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Status valid / renew now / expiring / expired / renewal applied / applied in time (deemed) / no expiry / pending / closed.
- E-mail reminders at chosen days and the lead days, escalation to back-up and a named person every 30 days after expiry, logged when no mail server.
- Daily scheduler.
- Renewals, expiries, returns and replies in the Compliance Calendar CAL1.
- Alerts in the alert list.

## Built to be sold on its own
All licence code is in server/src/lic/ with its own lic_* tables (migration 1300). It reaches the books, users and mail only through server/src/lic/common.ts, and adds its dates to the Compliance Calendar only when the module is on.

## Not covered yet
- Filing on government portals (Nivesh Mitra, FoSCoS, OCMMS, DGFT) is done on the portal; Numera keeps the acknowledgement.
- Usual validity and lead days are typical values and differ by state and unit category: each licence keeps its own dates.
