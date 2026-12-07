-- Numera 404: SAL-31 field and van sales. A salesman (linked to a login) works a beat: outlets in visiting order; at
-- each outlet a call (check in with location, take an order, sell from the van, collect money, or note why nothing was
-- done; check out). A van is a godown loaded in the morning and unloaded at day end, when the cash is handed over.
alter table salesman add column if not exists user_id uuid references app_user(id) on delete set null;
alter table salesman add column if not exists van_godown_id uuid references godown(id) on delete set null deferrable initially deferred;
alter table salesman add column if not exists cash_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred;
create unique index if not exists salesman_user on salesman (company_id, user_id) where user_id is not null;
alter table ledger add column if not exists beat_seq int;   -- order of the outlet in its beat

create table if not exists beat_call (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  salesman_id   uuid not null references salesman(id) on delete cascade,
  beat_id       uuid references beat(id) on delete set null,
  customer_id   uuid not null references ledger(id) on delete cascade deferrable initially deferred,
  call_date     date not null,
  check_in_at   timestamptz not null default now(),
  check_out_at  timestamptz,
  lat           numeric(9,6),
  lng           numeric(9,6),
  outcome       text check (outcome in ('productive','collection','no_order','closed')),
  reason        text,                   -- why nothing was ordered (no_order / closed)
  note          text,
  order_ids     uuid[] not null default '{}',   -- sales orders (trade_doc)
  invoice_ids   uuid[] not null default '{}',   -- van sales (voucher)
  receipt_ids   uuid[] not null default '{}',   -- money collected (voucher)
  ordered       numeric(14,2) not null default 0,
  sold          numeric(14,2) not null default 0,
  collected     numeric(14,2) not null default 0,
  created_by    uuid references app_user(id) on delete set null
);
create index if not exists beat_call_day on beat_call (company_id, call_date, salesman_id);

create table if not exists van_day (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  salesman_id    uuid not null references salesman(id) on delete cascade,
  number         text not null,
  day            date not null,
  from_godown_id uuid references godown(id) on delete set null,
  load_docs      uuid[] not null default '{}',   -- stock transfers into the van
  unload_doc_id  uuid,
  status         text not null default 'open' check (status in ('open','closed')),
  cash_expected  numeric(14,2) not null default 0,
  cash_handed    numeric(14,2) not null default 0,
  short          numeric(14,2) not null default 0,
  settle_voucher_id uuid references voucher(id) on delete set null deferrable initially deferred,
  note           text,
  closed_at      timestamptz,
  created_by     uuid references app_user(id) on delete set null,
  unique (company_id, number), unique (company_id, salesman_id, day)
);
