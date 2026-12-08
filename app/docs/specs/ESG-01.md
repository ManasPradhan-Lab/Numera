# ESG-01 Setup: sites, settings and emission factors (ESG › Setup: ESS1 ESG Settings and Sites, EFL1 Factors and Maps)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo ESG, SAP Sustainability, Microsoft Sustainability Manager, Salesforce Net Zero, Updapt, Sprih, Sustainiam, Zoho and Tally (see "Numera ESG benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Factors.** On first use each company gets Indian starting factors: CEA CO2 baseline grid factor (0.727 kg/kWh, v20 for 2023-24), IPCC 2006 fuel factors with net calorific values (diesel, petrol, LPG, PNG, coal, furnace oil, biomass), vehicle fuels, AR5 refrigerant GWPs (R-22, R-410A, R-32, R-134a), rooftop solar and green power at zero, and rough spend-based Scope 3 factors per rupee. Every factor shows its source and year and can be changed; "work out again" recalculates entries of years not locked.
- **Settings.** PPP rate (IMF, rupees per international dollar) for BRSR Core PPP intensity, output unit and output per year, revenue per year when the books are not complete, person-hours per year, commuting distance and working days, departments counted as workers, and Section A facts (listed, exchanges, paid-up, contact, boundary, assurance provider, NIC codes).
- **Sites.** Plants, offices, warehouses; made from the branches in one click or added by hand.
- **Maps.** Bought items that are fuel or power (with units per item unit, e.g. 1 barrel = 200 litres) so purchase bills fill activity data; expense, purchase and fixed-asset ledgers mapped to GHG Protocol Scope 3 categories. "Suggest" maps unmapped ledgers by group and name (freight 4, travel 6, waste 5, fixed assets 2, purchases and other expenses 1; salaries, taxes, interest, power and fuel left out).
- **Year lock.** Approve and lock a year once final: no entry in its months can change; only the owner can unlock.

## Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

## Not covered yet
- Market-based Scope 2 (supplier-specific factors) is done by adding a factor; there is no separate market-based column yet.
