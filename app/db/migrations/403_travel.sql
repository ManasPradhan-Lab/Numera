-- Numera 403: HR-31 travel and expense. A trip is asked for and approved before travel, with an advance paid from the
-- bank; afterwards one claim for the trip (daily allowance, hotel, tickets, kilometres by own vehicle) settles the
-- advance: the rest is repaid (bank or salary) or, when the advance was more, recovered through salary.
create table if not exists travel_policy (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  grade           text not null default 'all',      -- employee.travel_grade, or 'all'
  da_per_day      numeric(10,2) not null default 0, -- daily allowance (food, local travel)
  hotel_per_night numeric(10,2) not null default 0, -- 0 = no limit
  rate_two        numeric(8,2) not null default 0,  -- own two-wheeler, per km
  rate_four       numeric(8,2) not null default 0,  -- own car, per km
  modes           text[] not null default '{bus,train,air,cab,own_two,own_four}',
  unique (company_id, grade)
);
alter table employee add column if not exists travel_grade text;

create table if not exists trip (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  employee_id     uuid not null references employee(id) on delete cascade,
  number          text not null,
  purpose         text not null,
  from_city       text not null,
  to_city         text not null,
  start_date      date not null,
  end_date        date not null,
  mode            text not null,
  est_cost        numeric(14,2) not null default 0,
  advance         numeric(14,2) not null default 0,  -- asked for
  advance_paid    numeric(14,2) not null default 0,
  advance_voucher_id uuid references voucher(id) on delete set null,
  recover_amount  numeric(14,2) not null default 0,  -- advance more than the claim: recovered through salary
  status          text not null default 'draft' check (status in ('draft','submitted','approved','rejected','claimed','settled','to_recover','cancelled')),
  decided_by      uuid references app_user(id) on delete set null,
  decided_at      timestamptz,
  reason          text,
  created_by      uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (company_id, number), check (end_date >= start_date)
);
alter table expense_claim add column if not exists trip_id uuid references trip(id) on delete set null;
alter table expense_claim add column if not exists advance_adjusted numeric(14,2) not null default 0;
alter table expense_claim add column if not exists adjust_voucher_id uuid references voucher(id) on delete set null;
alter table expense_claim_line add column if not exists km numeric(10,1);
alter table expense_claim_line add column if not exists vehicle text check (vehicle in ('two','four'));
alter table expense_claim_line add column if not exists over_policy text;
alter table expense_claim_line add column if not exists allowance boolean not null default false; -- daily allowance by policy: no bill needed
