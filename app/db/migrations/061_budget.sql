-- Numera 061: budgets (ACC-10). A budget covers a financial year; each line is a ledger or a whole group, with an
-- amount for each month. Income and expense lines are compared with the books in Budget vs Actual.
create table if not exists budget (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  fiscal_year_id uuid not null references fiscal_year(id) on delete cascade,
  name        text not null check (length(name) between 1 and 80),
  note        text,
  is_active   boolean not null default true,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, fiscal_year_id, name)
);
create table if not exists budget_line (
  budget_id   uuid not null references budget(id) on delete cascade,
  ledger_id   uuid references ledger(id) on delete cascade,
  group_id    uuid references account_group(id) on delete cascade,
  month       text not null check (month ~ '^\d{4}-\d{2}$'),
  amount      numeric(18,2) not null check (amount >= 0),
  check ((ledger_id is null) <> (group_id is null))
);
create unique index if not exists budget_line_key on budget_line (budget_id, coalesce(ledger_id, group_id), month);
