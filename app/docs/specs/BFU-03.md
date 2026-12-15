# BFU-03 Narrations and bank rules (Accounting › Bank Feeds and UPI: BFR1 Bank Rules)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime Connected Banking, Zoho Books, RazorpayX, Busy and myBillBook (see "Numera bank feeds and UPI benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Mode (UPI, IMPS, NEFT, RTGS, ACH, cheque, cash, card, charges, interest), UTR or RRN, UPI ID and name read from each narration (or the reference column); rules by words, starts with, exact, pattern or UPI ID, plus mode, amount range, money in or out and bank, to a ledger with a narration template; priority; try on open lines; rule made from a line; post on import or on Run; hits counted
- Reads the usual Indian narrations: UPI/RRN/NAME/vpa@bank/note, UPI-NAME-vpa-IFSC-RRN-note, NEFT-UTR-NAME, IMPS/P2A/RRN/NAME, RTGS, ACH / NACH, charges, interest, cash and cheques.
- A rule fits when every condition given fits; punctuation and spacing do not matter. Lowest priority number first; the first rule that fits posts.
- Narration template: {name} {vpa} {utr} {mode} {desc}.
- Try It shows which open lines a rule would post and which an earlier rule would take first.

## Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

## Not covered yet
- Rules post a receipt, payment or contra to one ledger; splitting one line over several ledgers is done by hand.
