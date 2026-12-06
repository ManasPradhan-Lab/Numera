# PLT-19 Customisation and add-ons (AD01)

## What it does
Settings > Setup > Add-ons offers ready-made sets of extra fields and reports for a trade. Installing one adds the custom fields to the
screens, and to the invoice print where marked, and adds the reports to Report Builder as shared reports. The catalogue has 8 add-ons:
- Transport and Dispatch
- Pharmacy and Medical
- Contractors and Sites
- Textile Traders
- Vehicle Workshop
- Exporters
- Jewellers
- Lead Sources and Budgets

You can also:
- **Install from file**: a JSON add-on file that another company or a CA exported.
- **Export this set-up**: this company's active custom fields and shared reports as an add-on file, to set up a branch or a client the same way.
- **Remove**: fields with no values and the add-on's reports are deleted. Fields that already hold values are switched off, and their values are kept.
  Anything that was already there before the install is skipped, and is left alone on removal.

## Safety
- Add-ons are data, not code. A manifest can only add custom fields and saved reports.
- Each field and report goes through the same checks as one entered by hand, using the existing custom-field and report-builder routes.
- Report columns and filters must be ones Report Builder knows. Unknown record kinds, sources, columns and filter operators are refused.
- A file is limited to 200 KB, 40 fields and 20 reports.
- If one part of an install fails, the parts already made are taken out again.
- "Scripting" in the plan is met by these declarative add-ons plus the existing rules (approval rules, custom fields, saved reports, webhooks
  and the API). Running uploaded program code on the server is deliberately not offered.

## Data
Migration 097: addon_install (manifest, ids it created, source catalogue|file). The same migration adds company_invite for the PLT-13 invitations.

## Files
server/src/routes/addons.ts, web/src/screens/addons.tsx, tests/addons.test.ts.
