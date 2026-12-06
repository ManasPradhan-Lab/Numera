# ACC-01 Indian chart of accounts and groups

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Purpose
Every new company starts with the standard Indian 28-group chart (Tally-style names), mapped to Schedule III heads so the balance sheet and P&L need no extra setup.

## Groups (Schedule III head)
Capital Account [equity]; Reserves & Surplus [equity.reserves]; Loans (Liability), Secured Loans, Unsecured Loans [ncl.borrowings]; Bank OD A/c [cl.borrowings]; Current Liabilities [cl]; Duties & Taxes, Suspense A/c, Branch / Divisions [cl.other]; Provisions [cl.provisions]; Sundry Creditors [cl.payables]; Fixed Assets [nca.ppe]; Investments [nca.investments]; Misc. Expenses (Asset) [nca.other]; Current Assets [ca]; Bank Accounts, Cash-in-Hand [ca.cash]; Deposits (Asset) [ca.other]; Loans & Advances (Asset) [ca.loans]; Stock-in-Hand [ca.inventories]; Sundry Debtors [ca.receivables]; Sales Accounts, Direct Incomes [pl.revenue]; Indirect Incomes [pl.other_income]; Purchase Accounts [pl.purchases]; Direct Expenses [pl.direct]; Indirect Expenses [pl.other_exp].

## Rules
- Users add sub-groups under any group; a sub-group inherits nature and Schedule III head from its parent.
- Default ledgers created with each company: Profit & Loss A/c, Cash, Sales, Purchase, Output and Input CGST/SGST/IGST, rounding. Their names and places are fixed.
- Ledger names are unique in a company (case ignored). GSTIN, PAN and state are checked against each other.
- Opening balances: total debit must equal total credit (shown as a difference until it does).

## Screens
LD01 Ledgers, GR01 Account Groups.
