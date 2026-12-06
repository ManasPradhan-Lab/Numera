-- HR-05 loans and salary advances to employees (recovered through payroll), NPS and gratuity.
create table employee_loan (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  employee_id  uuid not null references employee(id) on delete cascade,
  kind         text not null default 'loan' check (kind in ('loan','advance')),
  amount       numeric(14,2) not null check (amount > 0),
  given_on     date not null,
  emi          numeric(14,2) not null check (emi > 0),
  start_month  text not null check (start_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  interest_rate numeric(5,2) not null default 0,      -- for the perquisite note; recovery here is principal only
  skip_months  text[] not null default '{}',
  status       text not null default 'active' check (status in ('active','closed','cancelled')),
  voucher_id   uuid references voucher(id) on delete set null,
  note         text,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now()
);
alter table employee add column if not exists nps_pran text check (nps_pran is null or nps_pran ~ '^\d{12}$');
alter table employee add column if not exists nps_er_pct numeric(4,1) not null default 0 check (nps_er_pct between 0 and 14);
alter table employee add column if not exists nps_ee_pct numeric(4,1) not null default 0 check (nps_ee_pct between 0 and 20);
alter table employee add column if not exists fixed_term boolean not null default false;   -- gratuity after 1 year (Code on Social Security)
