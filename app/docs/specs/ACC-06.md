# ACC-06 Bank feeds and auto-reconciliation

_Written from the rules as built and tested, 6 Dec 2026. For review by the CA panel: mark anything that is wrong or missing._

## Built
- Import a bank statement (CSV from any bank: date, description, ref, withdrawal, deposit, balance). Re-importing skips lines already in.
- Auto-match: same amount and side; the cheque/UTR number or the closest date (within 10 days) wins.
- Unmatched statement lines stay listed for manual matching or entry.

## Screen
BS01 Import Statement.

## Not yet
Direct bank feeds through account aggregator or bank APIs (needs a provider; will ask before any paid service).
