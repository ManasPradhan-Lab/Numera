-- LOG-01..03 Logistics: transporters and freight rates, freight bills checked against trips, dispatch planning (documents grouped
-- into vehicle loads by route and capacity) and proof of delivery with shortage claims.
create table transporter (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  name          text not null,
  ledger_id     uuid references ledger(id) deferrable initially deferred,                     -- the transporter's account, for matching freight bills
  trans_id      text,                                  -- GSTIN or e-way bill transporter id
  contact       text,
  phone         text,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (company_id, name)
);
create table freight_rate (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  transporter_id uuid not null references transporter(id) on delete cascade,
  from_place    text not null,
  to_place      text not null,
  vehicle_type  text not null default '',
  basis         text not null default 'per_trip' check (basis in ('per_trip','per_kg')),
  rate          numeric(12,2) not null check (rate > 0),
  min_charge    numeric(12,2) not null default 0,
  valid_from    date not null,
  valid_to      date,
  created_at    timestamptz not null default now()
);
create index freight_rate_lookup on freight_rate (company_id, transporter_id, lower(to_place));
create table item_weight (
  item_id       uuid primary key references item(id) on delete cascade,
  company_id    uuid not null references company(id) on delete cascade,
  kg            numeric(12,3) not null check (kg > 0)  -- per base unit
);

create table dispatch (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,                       -- DL/0001
  date          date not null,
  from_place    text not null,
  route         text,
  transporter_id uuid references transporter(id) deferrable initially deferred,
  vehicle_type  text not null default '',
  vehicle_no    text,
  driver        text,
  capacity_kg   numeric(12,2),
  lr_no         text,
  freight_expected numeric(12,2),
  status        text not null default 'planned' check (status in ('planned','dispatched','delivered','cancelled')),
  dispatched_at timestamp,
  cancel_reason text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);
create table dispatch_stop (
  id            uuid primary key default gen_random_uuid(),
  dispatch_id   uuid not null references dispatch(id) on delete cascade,
  seq           int not null,
  voucher_id    uuid references voucher(id) deferrable initially deferred,
  trade_doc_id  uuid references trade_doc(id) deferrable initially deferred,
  party_id      uuid references ledger(id) deferrable initially deferred,
  place         text,
  weight_kg     numeric(12,2) not null default 0,
  packages      int,
  value         numeric(14,2) not null default 0,
  pod_status    text not null default 'pending' check (pod_status in ('pending','delivered','short','refused')),
  pod_at        timestamp,
  received_by   text,
  pod_note      text,
  short_value   numeric(14,2) not null default 0,       -- claim against the transporter
  pod_photo     bytea,
  pod_mime      text,
  check ((voucher_id is null) <> (trade_doc_id is null) or (voucher_id is null and trade_doc_id is null))
);
create index dispatch_stop_doc on dispatch_stop (voucher_id);
create index dispatch_stop_tdoc on dispatch_stop (trade_doc_id);

create table freight_bill (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  transporter_id uuid not null references transporter(id) deferrable initially deferred,
  bill_no       text not null,
  bill_date     date not null,
  amount        numeric(12,2) not null check (amount > 0),
  dispatch_ids  uuid[] not null,
  expected      numeric(12,2) not null,
  claims        numeric(12,2) not null default 0,
  status        text not null default 'checked' check (status in ('checked','approved','disputed')),
  note          text,
  voucher_id    uuid references voucher(id) deferrable initially deferred,                      -- the transporter's bill as booked in accounts
  decided_by    text,
  created_at    timestamptz not null default now(),
  unique (company_id, transporter_id, bill_no)
);
