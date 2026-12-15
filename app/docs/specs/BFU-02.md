# BFU-02 Account Aggregator consents and data (Accounting › Bank Feeds and UPI: BFA1 Account Aggregator Consents)
_Written from the rules as built and tested, 15 Dec 2026. Benchmarked against TallyPrime Connected Banking, Zoho Books, RazorpayX, Busy and myBillBook (see "Numera bank feeds and UPI benchmark.xlsx"). For review by the CA panel: mark anything that is wrong or missing._

## What it does
- Consents per bank feed with the AA (OneMoney, Finvu, CAMS Finserv, Anumati, NADL, Saafe, PhonePe AA, Protean, Yodlee AA), data period, fetch frequency, expiry and consent handle; status pending, active, paused, revoked, rejected and expired by date; ReBIT FI data (deposit account transactions with txnId, mode, balance) brought in from a file or pushed by the provider; repeat data skipped by transaction id
- Record a consent the account holder approved in the AA app: AA, data from / to (blank = ongoing), how often (once, hourly, daily, weekly, monthly), valid to, handle.
- Status: waiting for approval, active, paused, revoked, rejected; active or pending past its date shows as expired. Revoked and rejected cannot change: raise a new one.
- FI data in ReBIT JSON (account › Transactions › Transaction with type CREDIT / DEBIT, mode, amount, currentBalance, valueDate, narration, txnId) is read like a statement; a transaction id already in is skipped.

## Built to be sold on its own
All bank feed code is in server/src/bfu/ with its own bfu_* tables (migration 1450). It reaches the books only through server/src/bfu/common.ts; statement lines stay in Banking's store so Bank Reconciliation works on them.

## Not covered yet
- Numera is not itself a registered FIU: fetching through an AA needs an FIU partner or a provider (Setu, Finvu, OneMoney FIU services) who then pushes the data here.
