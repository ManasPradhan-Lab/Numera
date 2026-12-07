-- Numera 400: PLT-31 Move from Tally or Busy in one step. Masters, opening balances and old vouchers come across
-- together; each voucher brought in is remembered by its source key, so running the same files again adds nothing twice.
alter table import_run drop constraint if exists import_run_kind_check;
alter table import_run add constraint import_run_kind_check check (kind in ('ledgers', 'items', 'tally', 'migration'));
alter table import_run add column if not exists source text;          -- tally | busy (for migration runs)
alter table import_run add column if not exists detail jsonb;         -- per-step counts, date range, opening difference

create table if not exists import_voucher_map (
  company_id uuid not null references company(id) on delete cascade,
  source     text not null check (source in ('tally', 'busy')),
  source_key text not null,                                            -- Tally GUID, else type|number|date
  voucher_id uuid not null references voucher(id) on delete cascade,
  run_id     uuid references import_run(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (company_id, source, source_key)
);
create index if not exists import_voucher_map_run on import_voucher_map (run_id);
