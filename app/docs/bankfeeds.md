# Bank feeds and UPI (BFU-01..08)

Top menu **Accounting › Bank Feeds and UPI** (module key `bankfeeds`, needs Banking; launcher tile *Bank Feeds and UPI*).
Sold alone, in bundles or in the full ERP.

| Code | Screen | What |
|---|---|---|
| BFD1 | Bank Feeds Dashboard | Cash across banks (feed and books), lines to post, % done without typing, UPI this month, large debits, statements with gaps |
| BFC1 | Bank Connections | One feed per bank ledger: file, Account Aggregator, API push, e-mail; bring in a statement with preview and balance check |
| BFS1 | Feed Imports | Every import with lines, added, already in, matched, posted and the balance check |
| BFL1 | Feed Lines | Lines with mode, UTR, UPI ID, name; post to a ledger and bill in one step; run rules and UPI fit; make a rule from a line |
| BFR1 | Bank Rules | Words / pattern / UPI ID, mode, amount, side, bank → ledger and narration; try first; post on import or on Run |
| BFU1 | UPI Collections | UPI and IMPS money in by day, payer, RRN, the invoice it fits, post receipt |
| BFV1 | UPI IDs and QR | Own UPI IDs by bank, parties' UPI IDs (typed or learned), UPI link and QR for any amount and invoice |
| BFG1 | Gateway Settlements | Razorpay, PhonePe, Paytm, Cashfree, PayU, Pine Labs ... payouts: receipts for named invoices, payout journal with MDR and GST, tied to the bank line |
| BFA1 | Account Aggregator Consents | AA, data period, frequency, expiry, handle and status |

## Rules
- **Formats**: CSV / Excel text of 24 Indian banks (bank found by name or IFSC in the first lines), any file with the usual columns,
  MT940, CAMT.053, Account Aggregator ReBIT JSON. Newest-first files are put back in date order.
- **Duplicates**: same bank, date, amount and side, and the same UTR, transaction id or narration = already in (skipped).
- **On import**: match to book entries (BR01), then rules marked *post on import*, then UPI / IMPS credits that fit exactly one
  invoice (or a known payer on account). Settings can turn matching, UPI posting and UPI ID learning off.
- **Balance check**: each line's balance must be the previous balance plus deposit less withdrawal; a jump means lines are missing.
- **UPI fit points**: invoice number in the narration 60, known payer UPI ID with the same amount 40, same amount 30, payer name up to 20.
  Sure at 70 or more with no other within 10.
- **Settlement**: net = payments − refunds − charges − GST on charges. Payout journal: bank Dr net, Payment Gateway Charges Dr,
  GST on Gateway Charges (ITC to check) Dr, Payment Gateway Clearing Cr (gross − refunds).
- **Push**: `POST /api/bfu/connections/<id>/push` with an API key (read and write): `{ rows: [{date, description, ref, withdrawal, deposit, balance, txn_id, mode}] }`
  or `{ data: <AA FI JSON> }`.
- **Alerts** (`/api/bfu/alerts`, area Banking): bank vs books difference with nothing to post, missing lines, feeds stale 3 days,
  low balance, large debits, AA consents expiring in 15 days, lines not in the books.

## Code
- `db/migrations/1450_bank_feeds_upi.sql` (range 1450-1499), `server/src/bfu/` (core.ts readers and rules, common.ts the only link to the books,
  engine.ts, feeds.ts, rules.ts, settle.ts, dashboard.ts), `web/src/screens/bankfeeds.tsx`.
- Tests: `tests/bankfeeds.test.ts` (bfu01..07). Benchmark: `scripts/bfu-benchmark.py` -> "Numera bank feeds and UPI benchmark.xlsx".
