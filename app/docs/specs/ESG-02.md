# ESG-02 Energy and emissions data (Scope 1 and 2) (ESG › Environment: EAC1 Energy and Emissions)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo ESG, SAP Sustainability, Microsoft Sustainability Manager, Salesforce Net Zero, Updapt, Sprih, Sustainiam, Zoho and Tally (see "Numera ESG benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Entries.** Month, site, what was used (factor) and quantity; kg CO2e and GJ are worked out with the factor at save time. Optional amount, note and evidence (bill, meter photo or PDF up to 3 MB).
- **Pull from bills.** Purchase bills of mapped fuel and power items become entries (quantity × units per item), one per bill and factor, never twice; the site follows the bill's branch.
- **Pull fleet fuel.** Each diesel, petrol or CNG fill in the Fleet fuel log becomes a mobile combustion entry; electric vehicles are skipped.
- **Import.** Rows pasted from Excel (month, site, code, quantity, amount, note); every row is checked first and nothing is saved if one is wrong.
- **Approve and lock.** Entries start as draft; a reviewer approves them; a changed entry goes back to draft. Locked years refuse changes.

## Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

## Not covered yet
- Smart meter and IoT feeds are not planned; meter readings come by import.
