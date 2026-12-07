# PLT-02 Audit trail (edit log)

## What it does
Every entry, change, cancellation, deletion, sign-in and setting change is written to `audit_log` in the same transaction as the change. It records who made it, when, the record and the values before and after. A database trigger refuses any edit or delete of the log, even by the owner. This meets the Companies (Accounts) Rules requirement for an edit log that cannot be switched off.

Edit Log (AU01, Settings > Setup):
- Lists the changes between two dates. Filters: kind of record, action, person, and text the record contains (number, name or amount).
- Opening a row shows each changed field with its value before and after.
- Shows the latest 200 changes. Narrow the filters to see older ones.
- Only the owner, accountant and CA reviewer can open it.

## API
- `GET /api/audit?from&to&entity&action&user&q&limit` returns {from, to, more, rows}.
- `GET /api/audit/choices` returns the entities, actions and users in the log.

## Tests
- tests/audittrail.test.ts: a ledger added and renamed shows insert and update, with the name before and after. A bad date range gives 400. The sales role gets 403.
- plat.audit: the log cannot be changed.
