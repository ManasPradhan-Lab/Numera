# ESG-09 MSME ESG scorecard (ESG › Reports: ESC1 MSME ESG Scorecard)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo ESG, SAP Sustainability, Microsoft Sustainability Manager, Salesforce Net Zero, Updapt, Sprih, Sustainiam, Zoho and Tally (see "Numera ESG benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Questions.** 24 questions banks, buyers and rating agencies ask small companies, in Environment (40), Social (30) and Governance (30). Numera answers what its data shows (months measured, renewable use, targets, water, waste recovered, PF cover, women share, safety, training, policies, days payable, fines, breaches); a typed answer wins.
- **Score.** Weighted score per pillar, overall out of 100, grade A (80+), B (60+), C (40+), D; gaps sorted by the points each would add, with a tip; previous year shown.

## Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.
