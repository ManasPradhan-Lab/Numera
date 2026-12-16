# ASK-08 Suggested questions (Ask Numera panel TOP1-5 and Ask page ANA1)
_Written from the rules as built and tested, 16 Dec 2026. Asked for by Manas ("show me some wireframe and also give some suggestive question as well"). Wireframes: https://claude.ai/artifact/23CrdjVsubVhKKaQxkBFZU. For review: mark anything that is wrong or missing._

## What it does
Before the first question, the Ask Numera panel shows up to five suggested questions that suit the screen it was opened on. The screen's group decides first (GST Returns, GST Documents, TDS and TCS and Tax Compliance get the GST and TDS set; Banking gets Money and books; the Document Vault gets Your documents), then its top menu (Sales, Purchase and Vendors, Inventory and Production, HRMS, Accounting, Finance and Reports, Compliance, Settings). Other screens get a general set. The rest of the five are everyday questions (what is due this month, a Hinglish sales question, a document question). The Ask page shows three areas of three questions each. Pressing a question asks it.

Every suggested question is one Numera can answer today from the books tools, the due list, help pages, documents or notes. None asks Numera to post, change, file or pay anything: it only reads and suggests.

## Areas
Money and books, Sales, Purchase, GST and TDS, Stock, Payroll and HR, Your documents, How do I…, Hindi and Hinglish (web/src/lib/asksuggest.ts).

## Where it is
- Screen: web/src/screens/asknumera.tsx (Chat), web/src/lib/asksuggest.ts. Tests: ask08.suggest.

## Points for review
- Add or change the questions for an area as customers ask new things (Use and Feedback shows what people ask).
