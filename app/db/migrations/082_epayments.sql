-- Numera 082: ACC-21 e-payments from the books. Payment vouchers by NEFT, RTGS or IMPS are collected into a batch,
-- written as a bulk-upload file for the bank's net banking, and tracked until the bank pays them (UTR) or returns them.
create table if not exists epay_batch (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  number         text not null,
  date           date not null,
  bank_ledger_id uuid not null references ledger(id),
  format         text not null default 'csv' check (format in ('csv','pipe')),
  status         text not null default 'draft' check (status in ('draft','sent','done','cancelled')),
  created_by     uuid references app_user(id) on delete set null,
  created_at     timestamptz not null default now(),
  sent_at        timestamptz,
  unique (company_id, number)
);
create table if not exists epay_item (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  batch_id        uuid not null references epay_batch(id) on delete cascade,
  voucher_id      uuid not null references voucher(id) on delete cascade,
  party_ledger_id uuid references ledger(id) on delete set null,
  mode            text not null check (mode in ('neft','rtgs','imps')),
  amount          numeric(16,2) not null check (amount > 0),
  beneficiary     text not null,
  acno            text not null,
  ifsc            text not null,
  status          text not null default 'queued' check (status in ('queued','sent','paid','failed')),
  utr             text,
  reason          text,
  settled_on      date
);
create unique index if not exists epay_item_live on epay_item (voucher_id) where status in ('queued','sent','paid');
create index if not exists epay_item_batch on epay_item (batch_id);
