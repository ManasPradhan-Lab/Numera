-- Numera 063: voucher templates (ACC-17). A named set of lines for a voucher type: each line a ledger and side with a
-- fixed amount, a percentage of the amount entered, or the balance; applied on the voucher screen.
create table if not exists voucher_template (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null check (length(name) between 1 and 80),
  base_type   text not null,
  lines       jsonb not null,
  narration   text,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, base_type, name)
);
