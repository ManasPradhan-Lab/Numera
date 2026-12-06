-- Numera 150: close the month (AI-21). One row per company and month: what was done by the close routine or approved, the close note, and who closed it.
create table if not exists month_close (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  month       text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  status      text not null default 'open' check (status in ('open', 'closed')),
  actions     jsonb not null default '[]',      -- steps done: auto-match, depreciation, recurring, accruals (with voucher numbers), close
  memo        jsonb,                            -- close note written by AI
  memo_model  text,
  note        text,                             -- reason given to close with steps still open
  closed_by   uuid references app_user(id) on delete set null,
  closed_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, month)
);
