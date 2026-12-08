# ESG-07 Value chain partners (ESG › Social and Governance: EVC1 Value Chain Partners)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo ESG, SAP Sustainability, Microsoft Sustainability Manager, Salesforce Net Zero, Updapt, Sprih, Sustainiam, Zoho and Tally (see "Numera ESG benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Who.** Suppliers and customers each with 2% or more of the year's purchases or sales, biggest first until 75% is covered (SEBI March 2025 value chain rule), straight from posted bills and invoices.
- **Questionnaire.** Ten yes / partly / no questions per supplier (GHG measured, target, renewable, PCB consents, hazardous waste, PF/ESI, child labour, safety, code of conduct, certification), weighted score out of 100 kept per year.

## Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

## Not covered yet
- A supplier answering on their own link (supplier portal) is not built yet.
