# PLT-11 Multi-company consolidation (Group Accounts, CON1)

## What it does
Reports > Financial > Group Accounts combines the Balance Sheet and Profit & Loss of two or more companies the user can open,
as on a date, with each company's figures, what was taken out, and the group total side by side. Export and Print as usual.

## Rules
- Only companies where the user's role can read the accounts (owner, accountant, CA reviewer, viewer) can be picked; any other is refused.
- Each company's figures are its own statements for its financial year up to the date (same code as BS02 / PL01). Nothing is posted.
- Group companies are recognised in each other's books by a ledger whose GSTIN is the other company's GSTIN, or whose name is the other
  company's name or legal name.
- Eliminations (AS 21 idea): sales by A to B against B's purchases from A, and A's receivable from B against B's payable to A. Only the
  amount both books agree on is taken out from both sides, so the group Balance Sheet still balances and the group profit equals the sum
  of profits. The difference, and parties found on one side only, are listed for the accountant to reconcile.

## Not yet
- Unrealised profit in the buyer's closing stock, minority interest and goodwill on acquisition (needs shareholding data).
- Inter-company loans sitting outside trade receivables / payables are taken out of the receivables / payables heads.

## Files
server/src/routes/consolidation.ts (registered from reports.ts), web/src/screens/consolidation.tsx, tests/consolidation.test.ts.

## Changes from the test runs
- UX-24: Profit still held in group stock is taken out, as AS 21 asks. A group company may sell goods to another group company that still holds them at the date. The seller's profit on those goods is taken out of the group's inventories and reserves, and out of the group profit.
  - The estimate for each sale is: amount sold × share of the buyer's purchases still in its stock (closing stock ÷ purchases, at most all) × the seller's gross margin.
  - The accountant can type their own figure on the screen (`?upr=`). It is then shared out among the sales in the same proportions.
  - The working is shown under the Profit and Loss.
- UX-25: Amounts taken out are shown in brackets.
