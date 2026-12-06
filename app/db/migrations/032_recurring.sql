-- Numera 032: recurring sales invoices (SAL-05): a template raised on a schedule (monthly, quarterly, yearly), with a log of each run.
create table if not exists recurring_invoice (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  name          text not null,
  party_ledger_id uuid not null references ledger(id) deferrable initially deferred,
  template      jsonb not null,           -- invoice body without date: lines, charges, place_of_supply, narration, ref_no, terms
  frequency     text not null check (frequency in ('monthly','quarterly','half_yearly','yearly')),
  day           int not null check (day between 1 and 28),
  start_date    date not null,
  end_date      date,
  next_date     date,
  status        text not null default 'active' check (status in ('active','paused','ended')),
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, name)
);
create table if not exists recurring_run (
  id            uuid primary key default gen_random_uuid(),
  recurring_id  uuid not null references recurring_invoice(id) on delete cascade,
  for_date      date not null,
  voucher_id    uuid references voucher(id) on delete set null deferrable initially deferred,
  error         text,
  run_at        timestamptz not null default now()
);
create index if not exists recurring_run_by on recurring_run (recurring_id, run_at desc);
