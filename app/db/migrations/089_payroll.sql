-- HR-02 salary structures and payslips: pay heads, each employee's structure by date, monthly payroll runs and payslips.
create table salary_component (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  code        text not null,
  name        text not null,
  kind        text not null check (kind in ('earning','deduction')),
  calc        text not null default 'fixed' check (calc in ('fixed','pct_basic','pct_gross','ot')),
  prorate     boolean not null default true,     -- cut for loss of pay
  taxable     boolean not null default true,     -- counts for salary TDS (HR-04)
  pf_wage     boolean not null default false,    -- counts as PF wages (HR-03)
  esi_wage    boolean not null default true,     -- counts as ESI wages (HR-03)
  ledger_id   uuid references ledger(id) on delete set null,  -- where a deduction is credited (blank: "<name> Payable")
  sort        int not null default 50,
  is_active   boolean not null default true,
  unique (company_id, code)
);

create table salary_structure (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  employee_id uuid not null references employee(id) on delete cascade,
  from_date   date not null,
  lines       jsonb not null default '[]',        -- [{code, value}] value = rupees a month, % or OT multiple
  note        text,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (employee_id, from_date)
);

create table payroll_run (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  month       text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  status      text not null default 'draft' check (status in ('draft','posted','cancelled')),
  voucher_id  uuid references voucher(id) on delete set null,     -- salary journal
  pay_voucher_id uuid references voucher(id) on delete set null, -- salary paid from bank
  totals      jsonb not null default '{}',
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  posted_at   timestamptz
);
create unique index payroll_run_live on payroll_run (company_id, month) where status <> 'cancelled';

create table payslip (
  id          uuid primary key default gen_random_uuid(),
  run_id      uuid not null references payroll_run(id) on delete cascade,
  company_id  uuid not null references company(id) on delete cascade,
  employee_id uuid not null references employee(id) on delete cascade,
  month_days  int not null,
  paid_days   numeric(6,1) not null,
  lop_days    numeric(6,1) not null default 0,
  ot_hours    numeric(7,2) not null default 0,
  lines       jsonb not null default '[]',        -- [{code, name, kind, full, amount}]
  adjust      jsonb not null default '[]',        -- one-off lines for this month [{name, kind, amount}]
  gross       numeric(14,2) not null default 0,
  deductions  numeric(14,2) not null default 0,
  net         numeric(14,2) not null default 0,
  unique (run_id, employee_id)
);
