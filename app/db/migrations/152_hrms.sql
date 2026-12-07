-- Numera 152: HRMS additions (HR-07..HR-11).
-- HR-07 biometric attendance: punches from a device file, the device's user number on the employee, in/out and late on attendance.
-- HR-08 shift rosters: shifts, a default shift per employee and day-by-day roster.
-- HR-09 full and final settlement on exit. HR-10 recruitment and onboarding. HR-11 performance appraisals.

create table if not exists shift (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  code         text not null check (code ~ '^[A-Z0-9]{1,6}$'),
  name         text not null,
  starts       time not null,
  ends         time not null,
  break_min    int not null default 0 check (break_min between 0 and 240),
  grace_min    int not null default 10 check (grace_min between 0 and 120),
  full_hours   numeric(4,2) not null default 8 check (full_hours > 0 and full_hours <= 16),
  half_hours   numeric(4,2) not null default 4 check (half_hours >= 0),
  ot_after_min int not null default 30 check (ot_after_min between 0 and 240),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (company_id, code)
);

alter table employee add column if not exists shift_id uuid references shift(id);
alter table employee add column if not exists device_id text;
create unique index if not exists employee_device_id on employee (company_id, device_id) where device_id is not null;

create table if not exists roster (
  company_id   uuid not null references company(id) on delete cascade,
  employee_id  uuid not null references employee(id) on delete cascade,
  date         date not null,
  shift_id     uuid references shift(id),          -- null = weekly off on that day
  primary key (employee_id, date)
);
create index if not exists roster_company_date on roster (company_id, date);

create table if not exists punch_import (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  file_name   text,
  format      text not null,
  punches     int not null default 0,
  new_punches int not null default 0,
  days        int not null default 0,
  unknown     jsonb not null default '[]',
  from_date   date,
  to_date     date,
  created_by  uuid references app_user(id),
  created_at  timestamptz not null default now()
);

create table if not exists punch (
  company_id  uuid not null references company(id) on delete cascade,
  employee_id uuid not null references employee(id) on delete cascade,
  at          timestamp not null,                  -- local time as the device gave it
  import_id   uuid references punch_import(id) on delete set null,
  primary key (employee_id, at)
);
create index if not exists punch_company_at on punch (company_id, at);

alter table attendance add column if not exists source text check (source in ('manual','device'));
alter table attendance add column if not exists late_min int;
alter table attendance add column if not exists worked_min int;

create table if not exists exit_settlement (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  employee_id    uuid not null references employee(id),
  resign_date    date not null,
  last_day       date not null,
  reason         text,
  notice_days    int not null default 0,
  notice_served  int not null default 0,
  lines          jsonb not null default '[]',      -- [{code, name, kind earning|deduction, amount, note}]
  slip           jsonb,                            -- the final month's pay worked out
  total          numeric(14,2) not null default 0,
  status         text not null default 'draft' check (status in ('draft','posted','paid','cancelled')),
  voucher_id     uuid references voucher(id),
  pay_voucher_id uuid references voucher(id),
  created_by     uuid references app_user(id),
  created_at     timestamptz not null default now()
);
create unique index if not exists exit_settlement_live on exit_settlement (employee_id) where status <> 'cancelled';

create table if not exists job_opening (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  title       text not null,
  department  text,
  openings    int not null default 1 check (openings > 0),
  description text,
  status      text not null default 'open' check (status in ('open','on_hold','closed')),
  created_at  timestamptz not null default now()
);

create table if not exists candidate (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  opening_id    uuid references job_opening(id) on delete set null,
  name          text not null,
  phone         text,
  email         text,
  source        text,
  stage         text not null default 'applied' check (stage in ('applied','screening','interview','offer','joined','rejected','withdrawn')),
  expected_ctc  numeric(14,2),
  offered_ctc   numeric(14,2),
  joining_date  date,
  notes         jsonb not null default '[]',       -- [{at, by, stage, text, rating}]
  employee_id   uuid references employee(id),
  created_at    timestamptz not null default now()
);
create index if not exists candidate_company on candidate (company_id, stage);

create table if not exists onboarding_task (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  employee_id uuid not null references employee(id) on delete cascade,
  item        text not null,
  sort        int not null default 0,
  done        boolean not null default false,
  done_at     timestamptz,
  note        text
);
create index if not exists onboarding_employee on onboarding_task (employee_id);

create table if not exists appraisal_cycle (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  period_from date not null,
  period_to   date not null,
  status      text not null default 'open' check (status in ('open','closed')),
  created_at  timestamptz not null default now(),
  check (period_to >= period_from)
);

create table if not exists appraisal (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  cycle_id      uuid not null references appraisal_cycle(id) on delete cascade,
  employee_id   uuid not null references employee(id) on delete cascade,
  goals         jsonb not null default '[]',       -- [{goal, weight, self, manager, comment}] scores 1..5
  self_note     text,
  manager_note  text,
  rating        numeric(3,2),
  increment_pct numeric(5,2),
  increment_from date,
  status        text not null default 'goals' check (status in ('goals','self','manager','closed')),
  structure_id  uuid references salary_structure(id),
  unique (cycle_id, employee_id)
);
