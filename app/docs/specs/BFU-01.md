# BFU-01 Bank connections and statement imports (Accounting › Bank Feeds and UPI: BFC1 Bank Connections, BFS1 Feed Imports)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime Connected Banking, Zoho Books, RazorpayX, Busy and myBillBook (see "Numera bank feeds and UPI benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- One feed per bank ledger (statement file, Account Aggregator, API push, e-mailed statement); 24 Indian bank formats found from the file plus any CSV with the usual columns, MT940, CAMT.053; preview with totals and running-balance check; duplicates skipped by UTR, transaction id or narration across file and feed; matched to book entries on import; pause, resume; import log
- Connect a bank ledger to a feed: statement file, Account Aggregator, push by API key (Settings › API and Webhooks), or e-mailed statement.
- Read the file the bank gave: CSV or Excel copied as text from SBI, HDFC, ICICI, Axis, Kotak, Yes, IDFC First, IndusInd, BoB, PNB, Canara, Union, BoI, Indian, IOB, Central, Federal, RBL, AU, Standard Chartered, HSBC, DBS, IDBI and co-operative banks (the bank is found from its name or IFSC in the first lines); any file with Date, Narration, Withdrawal / Deposit (or Amount with Dr/Cr) and Balance; SWIFT MT940; ISO 20022 CAMT.053; Account Aggregator JSON.
- Dates in every Indian style (05/04/26, 05-Apr-2026, 2026-04-05); amounts with lakh commas, Cr/Dr suffix or brackets; newest-first files put back in date order.
- Preview before saving: lines, period, deposits, withdrawals, opening and closing, and whether the balance carries line to line.
- A line already in from a file or a feed (same date, amount and side and the same UTR, transaction id or narration) is skipped.
- After import: matched to book entries (BR01 rules), then rules that post on import, then UPI credits that fit one invoice.
- Lines are kept in the same statement store as Bank Reconciliation (BR01) and Import Statement (BS01).

## Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

## Not covered yet
- A bank's own API needs a signed agreement or a paid provider; until then the bank or provider pushes lines with an API key.
- PDF statements: save them as CSV / Excel first.
