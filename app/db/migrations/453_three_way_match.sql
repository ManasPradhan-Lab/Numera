-- VMS-04 Three-way match (PO, GRN, bill) and payment holds.
create table if not exists vms_match_setting (
  company_id   uuid primary key references company(id) on delete cascade,
  qty_tol_pct  numeric(6,2) not null default 0 check (qty_tol_pct >= 0 and qty_tol_pct <= 50),
  rate_tol_pct numeric(6,2) not null default 0 check (rate_tol_pct >= 0 and rate_tol_pct <= 50),
  amount_tol   numeric(18,2) not null default 1 check (amount_tol >= 0),
  need_grn     boolean not null default true,
  auto_hold    boolean not null default true,
  updated_at   timestamptz not null default now()
);

-- Last match of each purchase bill. Worked out again when the bill changes.
create table if not exists vms_bill_match (
  voucher_id  uuid primary key references voucher(id) on delete cascade,
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid references ledger(id),
  result      text not null check (result in ('matched','exception','no_po')),
  lines       jsonb not null default '[]',
  issues      jsonb not null default '[]',
  checked_at  timestamptz not null default now()
);
create index if not exists vms_bill_match_company on vms_bill_match (company_id, result);

create table if not exists vms_payment_hold (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  voucher_id   uuid not null references voucher(id) on delete cascade,
  ledger_id    uuid references ledger(id),
  source       text not null check (source in ('match','manual')),
  reason       text not null,
  status       text not null default 'held' check (status in ('held','released')),
  held_by      uuid references app_user(id) on delete set null,
  held_at      timestamptz not null default now(),
  released_by  uuid references app_user(id) on delete set null,
  released_at  timestamptz,
  release_note text
);
create unique index if not exists vms_payment_hold_one on vms_payment_hold (voucher_id) where status = 'held';
create index if not exists vms_payment_hold_company on vms_payment_hold (company_id, status);
