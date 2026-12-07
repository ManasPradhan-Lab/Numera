-- CPX-01 Capex projects: budget by head, spend booked to the project's capital work-in-progress ledger, capitalisation to assets.
create table capex_project (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  number          text not null,
  name            text not null,
  purpose         text,
  budget          numeric(16,2) not null check (budget > 0),
  heads           jsonb not null default '[]',        -- [{head, budget}]
  tags            jsonb not null default '{}',        -- {voucher_line_id: head}
  ledger_id       uuid not null references ledger(id) deferrable initially deferred,
  start_on        date not null,
  target_on       date,
  approval_ref    text,
  status          text not null default 'open' check (status in ('open','capitalised','closed','cancelled')),
  close_note      text,
  created_by      uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (company_id, number),
  check (target_on is null or target_on >= start_on)
);

create table capex_capitalisation (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references capex_project(id) on delete cascade,
  date        date not null,
  voucher_id  uuid not null references voucher(id) deferrable initially deferred,
  amount      numeric(16,2) not null check (amount > 0),
  assets      jsonb not null default '[]',             -- [{asset_id, code, name, cost}]
  created_at  timestamptz not null default now()
);
