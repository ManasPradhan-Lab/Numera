-- VMS-08 Early-payment discounts (dynamic discounting): suppliers ask to be paid a bill before its due date for a discount
-- worked out from the buyer's yearly rate and the days gained; the buyer approves, which makes the payment and books the discount.
create table if not exists vms_epd_setting (
  company_id         uuid primary key references company(id) on delete cascade,
  active             boolean not null default false,
  apr                numeric(6,2) not null default 18 check (apr > 0 and apr <= 60),   -- yearly rate the discount is worked out at
  min_days           int not null default 7 check (min_days >= 1),                    -- at least this many days early
  monthly_budget     numeric(18,2) check (monthly_budget is null or monthly_budget > 0),
  bank_ledger_id     uuid references ledger(id) on delete set null,
  discount_ledger_id uuid references ledger(id) on delete set null,
  mode               text not null default 'neft' check (mode in ('neft','rtgs','imps')),
  updated_at         timestamptz not null default now()
);

create table if not exists vms_epd_request (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade,
  bill_name    text not null,
  bill_date    date,
  due_date     date not null,
  amount       numeric(18,2) not null check (amount > 0),
  pay_on       date not null,
  days_early   int not null,
  apr          numeric(6,2) not null,
  discount     numeric(18,2) not null check (discount >= 0),
  status       text not null default 'requested' check (status in ('requested','paid','declined','cancelled')),
  reason       text,
  voucher_id   uuid references voucher(id) on delete set null,
  login_id     uuid,
  decided_by   uuid references app_user(id) on delete set null,
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);
create unique index if not exists vms_epd_one on vms_epd_request (company_id, ledger_id, bill_name) where status in ('requested','paid');
