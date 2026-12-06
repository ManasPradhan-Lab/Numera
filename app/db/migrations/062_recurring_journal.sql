-- Numera 062: recurring journals and deferrals (ACC-12). A recurring journal posts the same entry every period; a
-- deferral spreads a prepaid expense or advance income over a number of months from a balance-sheet ledger to the P&L.
create table if not exists recurring_journal (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null check (length(name) between 1 and 100),
  kind        text not null check (kind in ('recurring','deferral')),
  template    jsonb not null,
  frequency   text not null default 'monthly' check (frequency in ('monthly','quarterly','half_yearly','yearly')),
  day         int not null check (day between 1 and 28),
  start_date  date not null,
  end_date    date,
  next_date   date,
  total_runs  int check (total_runs between 1 and 120),
  runs_done   int not null default 0,
  status      text not null default 'active' check (status in ('active','paused','ended')),
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);
create table if not exists recurring_journal_run (
  journal_id  uuid not null references recurring_journal(id) on delete cascade,
  for_date    date not null,
  voucher_id  uuid references voucher(id) on delete set null,
  error       text,
  run_at      timestamptz not null default now()
);
create index if not exists recurring_journal_due on recurring_journal (status, next_date);
