# ESG-06 Governance register and policies (ESG › Social and Governance: EGV1 Governance Register)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo ESG, SAP Sustainability, Microsoft Sustainability Manager, Salesforce Net Zero, Updapt, Sprih, Sustainiam, Zoho and Tally (see "Numera ESG benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **Policies.** One row per NGRBC principle: policy, board approved, web link, extends to value chain (BRSR Section B).
- **Register.** Complaints by stakeholder group (filed, pending at year end, including older ones still pending), fines and penalties with amount, bribery and conflict-of-interest cases, cyber incidents, data breaches, product recalls, green credits.
- **From the books.** Days of accounts payable (creditors at year end ÷ purchases and expenses × 365), purchases from MSMEs and from within India, top-10 supplier and customer concentration, related-party purchases (supplier onboarding flag); customer complaints from Helpdesk tickets.

## Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.
