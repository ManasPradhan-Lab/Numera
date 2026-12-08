-- SUB-01..04 Subscriptions and recurring billing (Sales › Subscriptions). A self-contained module: its own sub_* tables;
-- it reaches the books (customers, items, invoices, credit notes) only through server/src/subs/books.ts.
-- SUB-01 price book: plans and add-ons, pricing model, setup fee, trial, GST item; coupons.
create table if not exists sub_plan (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  code           text not null,
  name           text not null,
  kind           text not null default 'plan' check (kind in ('plan','addon')),
  item_id        uuid not null references item(id) deferrable initially deferred,                       -- service item: SAC and GST rate for the invoice
  period_months  int not null default 1 check (period_months in (1,3,6,12,24,36)),
  pricing        text not null default 'flat' check (pricing in ('flat','per_unit','tiered','volume')),
  price          numeric(18,2) not null default 0 check (price >= 0),      -- flat: per period; per unit: per unit per period
  tiers          jsonb not null default '[]',                              -- tiered/volume: [{upto: number|null, price}] per unit per period
  setup_fee      numeric(18,2) not null default 0 check (setup_fee >= 0),
  trial_days     int not null default 0 check (trial_days between 0 and 365),
  unit_name      text,                                                     -- users, machines, branches...
  description    text,
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  unique (company_id, code)
);

create table if not exists sub_coupon (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  code        text not null,
  kind        text not null check (kind in ('percent','amount')),
  value       numeric(18,2) not null check (value > 0),
  cycles      int check (cycles is null or cycles > 0),                   -- bills it applies to; empty = every bill
  valid_till  date,
  max_uses    int check (max_uses is null or max_uses > 0),
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (company_id, code)
);

-- SUB-02 subscriptions and contracts.
create table if not exists sub_setting (
  company_id     uuid primary key references company(id) on delete cascade,
  consolidate    boolean not null default true,     -- one invoice per customer and date for all its subscriptions
  auto_run       boolean not null default true,     -- raise due invoices every hour on their own
  run_as         uuid references app_user(id) on delete set null,   -- automatic runs sign in as this user (default: who made the subscription)
  updated_at     timestamptz not null default now()
);

create table if not exists sub_subscription (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  number          text not null,                                         -- SUB/0001
  customer_id     uuid not null references ledger(id) deferrable initially deferred,
  status          text not null default 'active' check (status in ('trial','active','paused','cancelled','expired')),
  start_date      date not null,
  trial_end       date,
  anchor_date     date not null,                                         -- billing periods are counted from here
  period_months   int not null check (period_months in (1,3,6,12,24,36)),
  align           text not null default 'anniversary' check (align in ('anniversary','calendar')),
  bill_timing     text not null default 'advance' check (bill_timing in ('advance','arrears')),
  term_months     int check (term_months is null or term_months > 0),     -- empty: runs till cancelled
  term_end        date,
  auto_renew      boolean not null default true,
  notice_days     int not null default 30 check (notice_days >= 0),
  escalation_pct  numeric(6,2) not null default 0 check (escalation_pct between 0 and 100),   -- price rise at each renewal
  billed_until    date not null,                                         -- first day not yet billed
  setup_billed    boolean not null default false,
  coupon_id       uuid references sub_coupon(id) on delete set null,
  coupon_left     int,                                                   -- bills the coupon still applies to (empty = all)
  pause_from      date,
  cancel_at       date,                                                  -- first day without service
  cancel_reason   text,
  contract_id     uuid references service_contract(id) on delete set null,   -- AMC contract this subscription bills
  ref_no          text,                                                  -- customer's PO / work order
  note            text,
  source          text not null default 'manual' check (source in ('manual','portal','amc','import')),
  created_by      uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (company_id, number)
);
create index if not exists sub_subscription_due on sub_subscription (company_id, status, billed_until);

create table if not exists sub_line (
  id              uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references sub_subscription(id) on delete cascade,
  plan_id         uuid not null references sub_plan(id) on delete cascade,
  qty             numeric(18,3) not null default 1 check (qty > 0),
  price           numeric(18,2),                                         -- agreed price per unit per plan period; empty = plan price
  from_date       date not null,
  to_date         date,                                                  -- last day; empty = open
  created_at      timestamptz not null default now()
);
create index if not exists sub_line_sub on sub_line (subscription_id);

create table if not exists sub_event (
  id              uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references sub_subscription(id) on delete cascade,
  at              timestamptz not null default now(),
  kind            text not null,                -- created, trial_converted, billed, changed, credited, paused, resumed, cancelled, renewed, expired, reactivated
  detail          jsonb not null default '{}',
  user_id         uuid references app_user(id) on delete set null
);
create index if not exists sub_event_sub on sub_event (subscription_id, at);

-- SUB-03 billing: each invoice or credit note made for a subscription, line by line.
create table if not exists sub_bill (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  voucher_id      uuid references voucher(id) on delete set null,
  number          text,
  kind            text not null check (kind in ('invoice','credit')),
  date            date not null,
  customer_id     uuid not null references ledger(id) deferrable initially deferred,
  amount          numeric(18,2) not null,         -- taxable value
  total           numeric(18,2),
  run_id          uuid,
  created_at      timestamptz not null default now()
);
create index if not exists sub_bill_company on sub_bill (company_id, date);

create table if not exists sub_bill_line (
  id              uuid primary key default gen_random_uuid(),
  bill_id         uuid not null references sub_bill(id) on delete cascade,
  subscription_id uuid not null references sub_subscription(id) on delete cascade,
  sub_line_id     uuid references sub_line(id) on delete set null,
  against_id      uuid references sub_bill_line(id) on delete cascade,   -- credit: the invoice line it reduces
  line_no         int not null,                   -- line of the voucher
  what            text not null check (what in ('recurring','setup','proration','credit')),
  period_from     date,
  period_to       date,
  qty             numeric(18,3) not null,
  rate            numeric(18,6) not null,
  amount          numeric(18,2) not null          -- taxable value of the line, after discount
);
create index if not exists sub_bill_line_sub on sub_bill_line (subscription_id, period_from);

create table if not exists sub_run (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  upto        date not null,
  auto        boolean not null default false,
  invoices    int not null default 0,
  amount      numeric(18,2) not null default 0,
  errors      jsonb not null default '[]',
  user_id     uuid references app_user(id) on delete set null,
  at          timestamptz not null default now()
);
