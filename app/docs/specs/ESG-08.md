# ESG-08 BRSR report and BRSR Core (ESG › Reports: EBR1 BRSR Report, EBC1 BRSR Core)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo ESG, SAP Sustainability, Microsoft Sustainability Manager, Salesforce Net Zero, Updapt, Sprih, Sustainiam, Zoho and Tally (see "Numera ESG benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **BRSR.** Section A, Section B and the nine principles of Section C in the SEBI numbering; each question answered from Numera data (tables for current and previous year) or typed (text, number, yes/no), with "only unanswered", export and print. Typed answers save when leaving the box; a locked year refuses changes.
- **BRSR Core.** The nine attributes with KPIs for reasonable assurance: GHG, water, energy, waste, wellbeing and safety, gender (wages to women, POSH), inclusive development (MSME and India sourcing, smaller towns), fairness (data breaches, payable days), openness (concentration, related parties). Intensities per ₹ crore of turnover, per US$ million PPP and per unit of output; each number names its source; warnings for drafts, missing months, missing PPP rate or output.

## Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

## Not covered yet
- XBRL for the stock exchange filing, and GRI, CDP and CSRD templates are not built.
