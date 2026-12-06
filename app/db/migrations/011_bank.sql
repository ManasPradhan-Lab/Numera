-- Numera 011: bank reconciliation. Each bank line gets the date it cleared in the bank;
-- imported statement lines are kept and linked to the book line they match.
alter table voucher_line add column bank_date date;
update voucher_line vl set bank_date = bi.bank_date from bank_instrument bi where bi.voucher_line_id = vl.id and bi.bank_date is not null;

create table bank_statement_line (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  ledger_id       uuid not null references ledger(id) deferrable initially deferred,
  txn_date        date not null,
  description     text not null default '',
  ref             text,
  withdrawal      numeric(18,2) not null default 0 check (withdrawal >= 0),
  deposit         numeric(18,2) not null default 0 check (deposit >= 0),
  balance         numeric(18,2),
  matched_line_id uuid references voucher_line(id) on delete set null,
  fingerprint     text not null,                    -- date|amounts|ref|description: the same line is never imported twice
  imported_by     uuid references app_user(id) on delete set null,
  imported_at     timestamptz not null default now(),
  check ((withdrawal = 0) <> (deposit = 0)),
  unique (ledger_id, fingerprint)
);
create index bank_statement_line_ledger on bank_statement_line (ledger_id, txn_date);
