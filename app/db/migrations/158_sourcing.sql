-- SRC-01..03 Sourcing: requests for quotation sent to several vendors (who can quote online through their own link),
-- quote comparison and award to a purchase order, rate contracts used on orders, and vendor contracts with renewal alerts.
create table rfq (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,
  date         date not null,
  due_on       date not null,                         -- quotes wanted by
  title        text not null,
  lines        jsonb not null,                        -- [{item_id, item, qty, uqc, spec}]
  terms        text,
  status       text not null default 'open' check (status in ('open','awarded','cancelled')),
  awarded_to   uuid references ledger(id) on delete set null,
  order_id     uuid references trade_doc(id) on delete set null,
  award_note   text,
  created_at   timestamptz not null default now(),
  unique (company_id, number),
  check (due_on >= date)
);

create table rfq_vendor (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  rfq_id       uuid not null references rfq(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade,
  token_hash   text not null unique,
  status       text not null default 'invited' check (status in ('invited','quoted','declined')),
  quote        jsonb,                                 -- {lines:[{rate, lead_days, note}], freight, other, payment_days, valid_until, note}
  quoted_at    timestamptz,
  quoted_by    text not null default 'vendor' check (quoted_by in ('vendor','staff')),
  views        int not null default 0,
  unique (rfq_id, ledger_id)
);

create table rate_contract (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade,
  number       text not null,
  from_date    date not null,
  to_date      date not null,
  lines        jsonb not null,                        -- [{item_id, item, rate, max_qty}]
  rfq_id       uuid references rfq(id) on delete set null,
  status       text not null default 'active' check (status in ('active','cancelled')),
  note         text,
  created_at   timestamptz not null default now(),
  unique (company_id, number),
  check (to_date >= from_date)
);

create table vendor_contract (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade,
  title        text not null,
  kind         text not null default 'supply' check (kind in ('supply','service','amc','lease','job_work','other')),
  from_date    date not null,
  to_date      date not null,
  value        numeric(18,2),
  notice_days  int not null default 30 check (notice_days >= 0),
  auto_renew   boolean not null default false,
  status       text not null default 'active' check (status in ('active','renewed','ended')),
  renewed_to   uuid references vendor_contract(id) on delete set null,
  note         text,
  created_at   timestamptz not null default now(),
  check (to_date >= from_date)
);
