# ESG-03 Scope 3 and GHG inventory (ESG › Environment: EGH1 GHG Inventory, ES31 Scope 3 from Spend)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo ESG, SAP Sustainability, Microsoft Sustainability Manager, Salesforce Net Zero, Updapt, Sprih, Sustainiam, Zoho and Tally (see "Numera ESG benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Scope 3 from spend.** Debits to mapped ledgers in the year × the category factor per rupee; plus Scope 3 activity entries (air km, tonne-km); plus employee commuting estimated as average headcount × km each way × 2 × working days.
- **Inventory.** Scope 1, 2 and 3 by source, site and month, energy in GJ with renewable share, intensity per ₹ crore, per US$ million PPP and per unit of output, against the previous year; draft entries counted.

## Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

## Not covered yet
- Supplier-specific (activity-based) Scope 3 data comes from the supplier questionnaire only as a score for now.
