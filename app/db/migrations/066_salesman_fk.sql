-- Ledgers point to salesmen and a salesman points to its commission ledger: make the second one deferrable so
-- company backups can restore both (see lib/backup.ts, which orders tables by non-deferrable foreign keys).
alter table salesman alter constraint salesman_ledger_id_fkey deferrable initially deferred;
