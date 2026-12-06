# ACC-23 Scenario and what-if reports

## What it does
Trial Balance (TB01), Profit and Loss (PL01) and Balance Sheet (BS02) leave held entries out of the books. Held entries are vouchers saved
as optional, and entries waiting for approval.

When the period has held entries, the report:
- lists them under a "not included" card; and
- shows a switch, "What if the N held entries were posted". Turn it on to see the same report as if they were posted. The report is marked
  "What-if" while the switch is on.

Profit and Loss also shows the profit in the books and the profit with the held entries, plus the difference.

Nothing is posted. Turning the switch off, or posting or approving the entries, returns to the books.

## Rules
- Held entries before the period change the openings, and those inside the period change the movements, exactly as posting would.
- Reversing entries (reverse_on) are respected the same way as for posted ones.
- The trial balance and the balance sheet still balance in the what-if view.

## API
`held=1` on /api/reports/trial-balance, /api/reports/profit-loss and /api/reports/balance-sheet.
Each response also carries `held`, `heldEntries` and, for P&L, `whatIf`: {booksProfit, withHeldProfit}.

## Files
server/src/routes/reports.ts (tb with held, heldList), web/src/screens/statements.tsx (HeldSwitch, HeldList), trialbalance.tsx, tests/whatif.test.ts.
