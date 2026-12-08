# ESG-05 Workforce and safety (ESG › Social and Governance: ESO1 Workforce and Safety)
_Written from the rules as built and tested, 8 Dec 2026. Benchmarked against Odoo ESG, SAP Sustainability, Microsoft Sustainability Manager, Salesforce Net Zero, Updapt, Sprih, Sustainiam, Zoho and Tally (see "Numera ESG benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- **From HRMS.** Employees and workers (by department list in settings) at year end by gender, permanent and other (fixed-term), leavers and turnover rate on the average of opening and closing headcount, PF and ESI cover, training hours attended per person.
- **From payroll.** Gross wages of posted runs, share paid to women (BRSR Core 6), median yearly pay by gender.
- **Safety register.** Lost-time injuries (need days lost), recordable, high-consequence, fatalities, near misses, first aid; numbered SI/0001. LTIFR = (LTI + high-consequence + fatalities) × 10^6 ÷ person-hours (typed, or estimated as average headcount × 8 h × working days).

## Built to be sold on its own
All ESG code is in server/src/esg/ with its own esg_* tables (migration 1050). It reads HRMS, payroll, fleet fuel, Helpdesk and the books where they exist and never writes to them.

## Not covered yet
- Differently abled counts and parental leave return rates are typed in the BRSR report (not in the employee master yet).
