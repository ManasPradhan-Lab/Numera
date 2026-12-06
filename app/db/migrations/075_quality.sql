-- Numera 075: MFG-07 quality checks. A plan per item says which receipts / production lots are inspected and against what;
-- an inspection records results and the quantity rejected, which moves to the Rejected Stock godown.
alter table godown add column if not exists is_rejected boolean not null default false;
create unique index if not exists godown_one_rejected on godown (company_id) where is_rejected;

create table if not exists qc_plan (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  item_id      uuid not null references item(id) on delete cascade,
  on_receipt   boolean not null default true,
  on_production boolean not null default false,
  sample_pct   numeric(6,2),
  parameters   jsonb not null default '[]',   -- [{name, min, max, unit} | {name, check:true}]
  notes        text,
  unique (company_id, item_id)
);

create table if not exists qc_inspection (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,
  date          date not null,
  stage         text not null check (stage in ('receipt','production')),
  source_kind   text not null check (source_kind in ('voucher','trade_doc','stock_doc')),
  source_id     uuid not null,
  source_no     text,
  party_ledger_id uuid references ledger(id) on delete set null,
  item_id       uuid not null references item(id) on delete cascade,
  godown_id     uuid references godown(id) on delete set null,
  qty_received  numeric(16,3) not null,
  qty_inspected numeric(16,3) not null,
  qty_rejected  numeric(16,3) not null default 0,
  results       jsonb not null default '[]',
  verdict       text not null check (verdict in ('pass','fail')),
  outcome       text not null check (outcome in ('accepted','part','rejected')),
  reason        text,
  transfer_id   uuid references stock_doc(id) on delete set null,
  status        text not null default 'posted' check (status in ('posted','cancelled')),
  cancel_reason text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);
create index if not exists qc_inspection_source on qc_inspection (company_id, source_id, item_id);
