# PLT-10 Regional languages

## What it does
- **Invoice print in 8 languages**: English, Hindi, Marathi, Gujarati, Tamil, Bengali, Telugu, Kannada. The labels print as
  "English / regional" (for example "Tax Invoice / कर बीजक"), so GST officers and transporters can still read every term while
  the customer reads their own language. The certificate line prints in English with the regional sentence below it.
- The print language comes from the customer's ledger (new **Language** field in LD01, the same one the Collection Coach uses)
  and can be changed on the invoice print toolbar for one print.
- **Hindi menus**: the हि / EN button in the top bar switches the top menu, drop-downs, side panel and screen search to Hindi.
  Screen codes (SI01, JV01...) do not change, and search finds a screen by its English or Hindi name. The choice is kept per browser.

## Rules
- Item names, party names and amounts are printed as entered; only the fixed labels are translated.
- The amount in words stays in English (Rule 46 does not ask for a language; regional words for amounts are planned later).
- Screens' own text (headings, buttons, messages) stays in English for now; menus are the first step.

## Open points
- Translations were written for the build and need a check by a native speaker of each language before release.
- More languages (Odia, Punjabi, Malayalam, Assamese) can be added in web/src/lib/printlang.ts.

## Files
web/src/lib/printlang.ts, web/src/lib/uilang.ts, web/src/screens/invoice.tsx (InvoicePrint), web/src/screens/ledgers.tsx,
web/src/shell/Shell.tsx, tests/languages.test.ts.
