# ESG-10 Targets and ESG dashboard (ESG › Overview: ESD1 ESG Dashboard; ESG › Reports: ETG1 Targets)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo ESG, SAP Sustainability, Microsoft Sustainability Manager, Salesforce Net Zero, Updapt, Sprih, Sustainiam, Zoho and Tally (see "Numera ESG benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Targets.** Scope 1, 2, 1+2, 3, energy, water, waste, LTIFR as a % cut from a base year; renewable share, waste recovered, women share, training hours as a level to reach. Progress = how far along the way, with met / on track (50%+) / behind.
- **Dashboard.** Scope 1+2 with change on last year, Scope 3, intensity, energy, renewable share, water, waste, people, LTIFR, fines, pending complaints, BRSR answered, scorecard and quickest gains, drafts to approve and months with no data.

## Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

## Not covered yet
- Reminders to data owners for missing months are not built yet.
