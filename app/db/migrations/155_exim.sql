-- EXM-01..04 Exports and imports: LUT, shipping bills with packing list, export incentives (RoDTEP, drawback),
-- export proceeds (EDPMS) and import payments (IDPMS) tracking, Advance Authorisation and EPCG licences.

create table exim_lut (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  fy          text not null,                  -- '2026-27'
  arn         text not null,
  filed_on    date not null,
  valid_from  date not null,
  valid_to    date not null,
  created_at  timestamptz not null default now(),
  unique (company_id, fy),
  check (valid_to >= valid_from)
);

create table exim_licence (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  kind            text not null check (kind in ('advance','epcg')),
  number          text not null,
  issued_on       date not null,
  import_until    date,
  obligation_until date not null,
  duty_saved      numeric(18,2) not null default 0,
  obligation      numeric(18,2) not null check (obligation >= 0),   -- export obligation value in INR (EPCG: 6 x duty saved)
  imports         jsonb not null default '[]',                     -- [{date, be_no, item, qty, value, duty_saved}]
  status          text not null default 'open' check (status in ('open','redeemed','lapsed')),
  closed_on       date,
  note            text,
  created_at      timestamptz not null default now(),
  unique (company_id, kind, number)
);

create table shipping_bill (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  voucher_id      uuid not null references voucher(id) on delete cascade,   -- the export invoice
  sb_no           text not null,
  sb_date         date not null,
  port_code       text not null,
  leo_date        date,                              -- let export order
  currency        text not null,
  fob_fc          numeric(18,2) not null check (fob_fc >= 0),
  exch_rate       numeric(12,4) not null check (exch_rate > 0),
  fob_inr         numeric(18,2) not null,
  packages        jsonb not null default '[]',      -- [{marks, description, qty, net_kg, gross_kg, size}]
  origin          text,                              -- certificate of origin number / note
  scheme          text not null default 'none' check (scheme in ('none','rodtep','drawback','both')),
  rodtep_pct      numeric(6,3) not null default 0,
  drawback_pct    numeric(6,3) not null default 0,
  rodtep_amount   numeric(18,2) not null default 0,
  drawback_amount numeric(18,2) not null default 0,
  incentive_voucher_id uuid references voucher(id) on delete set null,
  rodtep_received numeric(18,2) not null default 0,
  drawback_received numeric(18,2) not null default 0,
  licence_id      uuid references exim_licence(id) on delete set null,
  realise_by      date not null,
  realised        jsonb not null default '[]',      -- [{date, amount_fc, inr, irm, brc}]
  edpms_status    text not null default 'open' check (edpms_status in ('open','closed','extension','written_off')),
  created_at      timestamptz not null default now()
);
create unique index shipping_bill_voucher on shipping_bill (voucher_id);
create unique index shipping_bill_no on shipping_bill (company_id, port_code, sb_no);

create table import_payment (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  bill_of_entry_id uuid not null references bill_of_entry(id) on delete cascade,
  paid_on         date not null,
  currency        text not null,
  amount_fc       numeric(18,2) not null check (amount_fc > 0),
  inr             numeric(18,2),
  ref             text,                              -- SWIFT / remittance reference
  created_at      timestamptz not null default now()
);
create table import_settlement (
  bill_of_entry_id uuid primary key references bill_of_entry(id) on delete cascade,
  company_id      uuid not null references company(id) on delete cascade,
  currency        text not null default 'USD',
  invoice_fc      numeric(18,2) not null check (invoice_fc > 0),
  pay_by          date not null,
  idpms_status    text not null default 'open' check (idpms_status in ('open','closed','extension')),
  licence_id      uuid references exim_licence(id) on delete set null
);
