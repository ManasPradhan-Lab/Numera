-- PLT-09 Import: a record of each import (what, which file, how many rows were added, updated, skipped or failed).
create table if not exists import_run (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  user_id uuid references app_user(id) on delete set null,
  kind text not null check (kind in ('ledgers', 'items', 'tally')),
  file_name text,
  counts jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists import_run_company on import_run (company_id, created_at desc);
