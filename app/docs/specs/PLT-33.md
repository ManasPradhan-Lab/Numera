# PLT-33 Audit trail report for the statutory auditor (Companies Act)

_Written from the rules as built and tested, 8 Dec 2026. For review by the CA panel._

- **Law**: Companies (Accounts) Rules 2014, rule 3(1) proviso: accounting software must record an audit trail (edit log) of every transaction, with the date of each change, and it must not be possible to disable it. Companies (Audit and Auditors) Rules 2014, rule 11(g): the auditor reports whether the feature operated throughout the year for all relevant transactions, was not tampered with, and is preserved as required (books and papers for eight years, section 128(5)).
- **What the app already did (PLT-02)**: every save, change, cancellation and deletion writes an edit log row (who, when, values before and after); the database refuses any change or deletion of log rows. There is no setting to turn it off.
- **New: integrity**: each log row gets a SHA-256 hash of its content, written by the database on insert (older rows were hashed once when this was added). Seals, made every hour and whenever the report is opened, chain the hashes of each company's rows in order (each seal includes the previous seal). "Check Integrity" recomputes every row hash and seal: a row changed outside the application, or a row removed or added, shows as a mismatch. Seals are append-only too and are not carried into backups (a restored copy starts its own).
- **Report (Reports › Review, AUT1-AUT4)**, for a period (default: this financial year):
  - AUT1 Summary: log rows, entries created, changed after saving, cancelled or deleted, entered late; by record and action; by user; the statement for the auditor; integrity; vouchers made in the period that have no "created" row in the log (should be none).
  - AUT2 Entries changed: every change to vouchers, invoices, orders and stock entries after saving, field by field (before → after), cancellations with reasons, deletions of drafts.
  - AUT3 Masters and settings: ledgers, items, employees, salary structures, GST registrations, users and access, number series, company settings, lock dates, year closing.
  - AUT4 Entered late: entries made more than N days (default 7) after the date they carry.
  - **Excel for Auditor**: one workbook with sheets Summary, By record and action, By user, Entries changed, Entered late, Masters and settings, Without log row, Integrity.
- Only the owner, accountant and CA reviewer see it.

## Points for the CA panel
- Default "late" threshold 7 days: what do auditors usually look for (e.g. entries after the month's GST return)?
- Is the statement wording fine to place on file for rule 11(g)?
