-- SVC-01..04 Service and warranty: AMC / service contracts with visits and billing, serial-wise warranty, service tickets with
-- engineer visits, spares and customer sign-off, and customer complaints with root cause and CAPA.
create table service_contract (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,                       -- AMC/0001
  customer_id   uuid not null references ledger(id) deferrable initially deferred,
  kind          text not null default 'comprehensive' check (kind in ('comprehensive','non_comprehensive','labour_only')),
  covers        jsonb not null default '[]',          -- [{item_id, serial_no, location}]
  from_date     date not null,
  to_date       date not null check (to_date >= from_date),
  value         numeric(14,2) not null check (value >= 0),
  billing       text not null default 'upfront' check (billing in ('upfront','quarterly','monthly')),
  item_id       uuid references item(id) deferrable initially deferred,             -- service item the bills use
  visits        int not null default 0 check (visits between 0 and 52),   -- preventive visits a year
  response_hours int,
  status        text not null default 'active' check (status in ('active','renewed','cancelled')),
  renewed_from  uuid references service_contract(id) deferrable initially deferred,
  note          text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);
create table service_contract_bill (
  contract_id   uuid not null references service_contract(id) on delete cascade,
  period_from   date not null,
  voucher_id    uuid references voucher(id) deferrable initially deferred,
  primary key (contract_id, period_from)
);

create table warranty (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  item_id       uuid not null references item(id) deferrable initially deferred,
  serial_no     text not null,
  customer_id   uuid references ledger(id) deferrable initially deferred,
  voucher_id    uuid references voucher(id) deferrable initially deferred,                      -- sale it came from
  sold_on       date not null,
  months        int not null check (months between 0 and 240),
  ends_on       date not null,
  source        text not null default 'sale' check (source in ('sale','manual')),
  status        text not null default 'active' check (status in ('active','void')),
  note          text,
  created_at    timestamptz not null default now(),
  unique (company_id, item_id, serial_no)
);

create table service_ticket (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,                       -- ST/0001
  customer_id   uuid not null references ledger(id) deferrable initially deferred,
  contact       text,
  site          text,
  item_id       uuid references item(id) deferrable initially deferred,
  serial_no     text,
  kind          text not null default 'breakdown' check (kind in ('breakdown','installation','visit','warranty')),
  cover         text not null default 'chargeable' check (cover in ('warranty','amc','chargeable')),
  warranty_id   uuid references warranty(id) deferrable initially deferred,
  contract_id   uuid references service_contract(id) deferrable initially deferred,
  problem       text not null,
  priority      text not null default 'normal' check (priority in ('low','normal','high','critical')),
  engineer      text,
  opened_at     timestamp not null,                  -- IST wall-clock
  assigned_at   timestamp,
  visited_at    timestamp,
  resolved_at   timestamp,
  due_at        timestamp,
  status        text not null default 'open' check (status in ('open','assigned','resolved','closed','cancelled')),
  finding       text,
  action        text,
  spares        jsonb not null default '[]',          -- [{item_id, item, qty, uqc, value, journal}]
  stock_doc_ids uuid[] not null default '{}',
  spares_cost   numeric(14,2) not null default 0,
  charge        numeric(14,2) not null default 0,     -- service charge billed (chargeable)
  voucher_id    uuid references voucher(id) deferrable initially deferred,
  signed_by     text,
  rating        int check (rating between 1 and 5),
  feedback      text,
  closed_at     timestamp,
  cancel_reason text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);
create index service_ticket_open on service_ticket (company_id, status);

create table complaint (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,                       -- CC/0001
  customer_id   uuid not null references ledger(id) deferrable initially deferred,
  received_on   date not null,
  item_id       uuid references item(id) deferrable initially deferred,
  batch_or_serial text,
  ticket_id     uuid references service_ticket(id) deferrable initially deferred,
  category      text not null default 'quality' check (category in ('quality','delivery','billing','service','other')),
  severity      text not null default 'minor' check (severity in ('minor','major','critical')),
  description   text not null,
  containment   text,                                -- immediate correction
  root_cause    text,
  why           jsonb not null default '[]',          -- five whys
  corrective    text,
  preventive    text,
  owner         text,
  target_on     date,
  status        text not null default 'open' check (status in ('open','investigating','action','closed')),
  effective     boolean,
  closure_note  text,
  closed_on     date,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);
