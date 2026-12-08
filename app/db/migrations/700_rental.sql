-- Equipment rental (RNT-01..08). Self-contained: own tables rent_*; touches the books only through server/src/rent/books.ts
-- (customers = ledgers, rent invoices = sales invoices of a service item, deposits = receipt/payment vouchers).

-- Settings per company
create table rent_setting (
  company_id        uuid primary key references company(id) on delete cascade,
  buffer_days       int not null default 0 check (buffer_days between 0 and 30),        -- unit kept back after return (cleaning, checks)
  month_basis       text not null default 'calendar' check (month_basis in ('calendar','30day')),
  count_return_day  boolean not null default true,                                       -- hire runs from the day out to the day back, both counted
  sunday_free       boolean not null default false,
  late_fee_pct      numeric(6,2) not null default 100 check (late_fee_pct between 0 and 500), -- % of the day rate per day late (when not billed as running hire)
  hold_days         int not null default 3 check (hold_days between 1 and 60),           -- a hold lapses after this many days unless confirmed
  deposit_ledger_id uuid references ledger(id) on delete set null,
  terms             text,
  updated_at        timestamptz not null default now()
);

-- RNT-01 rental catalogue
create table rent_item (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references company(id) on delete cascade,
  code              text not null,
  name              text not null,
  category          text,
  track             text not null default 'unit' check (track in ('unit','bulk')),     -- unit: each machine has a number; bulk: counted (props, plates)
  uqc               text not null default 'NOS' references uqc(code),
  qty_owned         numeric(14,3) not null default 0 check (qty_owned >= 0),           -- bulk only
  sac               text not null default '997319' check (sac ~ '^99[0-9]{4}$'),
  gst_rate          numeric(5,2) not null default 18 check (gst_rate between 0 and 40),
  replacement_value numeric(14,2) check (replacement_value is null or replacement_value >= 0), -- charged for one lost
  deposit_each      numeric(14,2) not null default 0 check (deposit_each >= 0),
  min_days          int not null default 1 check (min_days between 1 and 365),
  hours_per_day     numeric(5,2) check (hours_per_day is null or hours_per_day > 0),     -- meter hours included per day; extra at the hour rate
  item_id           uuid references item(id) on delete set null,                        -- Numera service item used on rent invoices (made when first billed)
  kit_of            jsonb not null default '[]',                                          -- [{rent_item_id, qty}] parts that go out with one of this
  notes             text,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  unique (company_id, code)
);
create unique index rent_item_name on rent_item (company_id, lower(name));

-- Rates: list rate (ledger_id null) or a customer's agreed rate
create table rent_rate (
  id           uuid primary key default gen_random_uuid(),
  rent_item_id uuid not null references rent_item(id) on delete cascade,
  ledger_id    uuid references ledger(id) on delete cascade,
  period       text not null check (period in ('hour','day','week','month')),
  rate         numeric(14,2) not null check (rate >= 0)
);
create unique index rent_rate_one on rent_rate (rent_item_id, coalesce(ledger_id, '00000000-0000-0000-0000-000000000000'::uuid), period);

-- Serial units of 'unit' items (own or hired in from another rental firm)
create table rent_unit (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  rent_item_id uuid not null references rent_item(id) on delete cascade,
  unit_no      text not null,
  serial_no    text,
  godown_id    uuid references godown(id) on delete set null,          -- depot
  status       text not null default 'available' check (status in ('available','on_rent','repair','retired')),
  cost         numeric(14,2),
  bought_on    date,
  asset_ref    text,                                                   -- fixed asset register code
  meter        numeric(12,1) not null default 0,                      -- hour meter now
  hired_from   uuid references ledger(id) on delete set null,          -- sub-rented (cross-hire) from this supplier
  hire_cost    numeric(14,2),                                          -- what we pay per month for it
  hired_until  date,
  notes        text,
  created_at   timestamptz not null default now(),
  unique (company_id, unit_no)
);
create index rent_unit_item on rent_unit (rent_item_id);

-- RNT-02 quotes and bookings
create table rent_booking (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,
  status        text not null default 'quote' check (status in ('quote','hold','confirmed','active','returned','closed','cancelled')),
  ledger_id     uuid not null references ledger(id) deferrable initially deferred,
  site          text,
  site_address  text,
  site_state    text references state(code),
  contact       text,
  start_on      date not null,
  end_on        date not null,
  hold_until    date,
  billing       text not null default 'monthly' check (billing in ('monthly','weekly','end')),
  deposit_due   numeric(14,2) not null default 0,
  transport     numeric(14,2) not null default 0,                       -- delivery + pickup charge quoted
  notes         text,
  reason        text,                                                   -- why cancelled
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  confirmed_at  timestamptz,
  unique (company_id, number),
  check (end_on >= start_on)
);
create index rent_booking_co on rent_booking (company_id, status);

create table rent_booking_line (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid not null references rent_booking(id) on delete cascade,
  line_no      int not null,
  rent_item_id uuid not null references rent_item(id) deferrable initially deferred,
  qty          numeric(14,3) not null check (qty > 0),
  period       text not null check (period in ('day','week','month')),
  rate         numeric(14,2) not null check (rate >= 0),
  unique (booking_id, line_no)
);

-- RNT-03/04 movements: out to site (delivery challan) and back (return note)
create table rent_move (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  booking_id  uuid not null references rent_booking(id) on delete cascade,
  number      text not null,
  kind        text not null check (kind in ('out','in')),
  date        date not null,
  vehicle     text,
  driver      text,
  ewb_no      text,
  charge      numeric(14,2) not null default 0,                        -- transport / loading charged
  received_by text,
  notes       text,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, number)
);
create index rent_move_bk on rent_move (booking_id, date);

create table rent_move_line (
  id         uuid primary key default gen_random_uuid(),
  move_id    uuid not null references rent_move(id) on delete cascade,
  line_id    uuid not null references rent_booking_line(id) on delete cascade,
  unit_id    uuid references rent_unit(id) deferrable initially deferred,
  qty        numeric(14,3) not null check (qty > 0),
  meter      numeric(12,1),
  condition  text check (condition in ('ok','clean','damaged','missing')),
  charge     numeric(14,2) not null default 0 check (charge >= 0),      -- damage / shortage charge
  note       text
);
create index rent_move_line_line on rent_move_line (line_id);

-- RNT-05 security deposits (received, adjusted against bills, refunded)
create table rent_deposit (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  booking_id  uuid not null references rent_booking(id) on delete cascade,
  kind        text not null check (kind in ('received','adjusted','refunded')),
  date        date not null,
  amount      numeric(14,2) not null check (amount > 0),
  voucher_id  uuid references voucher(id) on delete set null,
  note        text,
  created_at  timestamptz not null default now()
);
create index rent_deposit_bk on rent_deposit (booking_id);

-- RNT-06 rent bills (each one a sales invoice in the books)
create table rent_bill (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  booking_id  uuid not null references rent_booking(id) on delete cascade,
  from_on     date not null,
  to_on       date not null,
  amount      numeric(14,2) not null,                                   -- before GST
  detail      jsonb not null default '[]',
  voucher_id  uuid references voucher(id) on delete set null,
  is_final    boolean not null default false,
  created_at  timestamptz not null default now()
);
create index rent_bill_bk on rent_bill (booking_id, to_on);
