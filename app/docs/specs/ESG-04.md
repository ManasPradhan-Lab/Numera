# ESG-04 Water and waste (ESG › Environment: EWT1 Water, EWS1 Waste)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo ESG, SAP Sustainability, Microsoft Sustainability Manager, Salesforce Net Zero, Updapt, Sprih, Sustainiam, Zoho and Tally (see "Numera ESG benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Water.** Withdrawal by source (surface, ground, third party, seawater, rain, other), discharge by destination and treatment level, recycled water, by month and site, with a flag for water-stressed areas. Consumption = withdrawal − discharge.
- **Waste.** BRSR categories (plastic, e-waste, bio-medical, C&D, battery, radioactive, other hazardous, other non-hazardous) and what was done (recycled, re-used, other recovery, incinerated, landfilled, other disposal, stored). Hazardous, e-waste, bio-medical, battery and radioactive waste need the authorised handler.

## Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.
