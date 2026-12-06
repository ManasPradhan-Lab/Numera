-- HR-04 TDS on salary: tax regime per employee, the year's investment declaration, and salary TDS deposits.
alter table employee add column if not exists tax_regime text not null default 'new' check (tax_regime in ('new','old'));

create table tax_declaration (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  employee_id uuid not null references employee(id) on delete cascade,
  year_start  date not null,
  items       jsonb not null default '{}',   -- rent_month, metro, sec80c, sec80d, sec80ccd1b, home_loan_interest, other_income, prev_income, prev_tds, prev_pt
  updated_by  uuid references app_user(id) on delete set null,
  updated_at  timestamptz not null default now(),
  unique (employee_id, year_start)
);

alter table statutory_payment drop constraint if exists statutory_payment_kind_check;
alter table statutory_payment add constraint statutory_payment_kind_check check (kind in ('pf','esi','pt','lwf','tds'));
