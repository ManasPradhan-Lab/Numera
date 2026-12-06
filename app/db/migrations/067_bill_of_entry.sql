-- PUR-05 Import bill of entry: customs duty (BCD, Social Welfare Surcharge) and IGST paid on goods imported.
create table bill_of_entry (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  be_no        text not null,
  be_date      date not null,
  port_code    text not null,
  supplier_id  uuid references ledger(id),          -- the overseas supplier
  purchase_id  uuid references voucher(id),         -- the supplier's bill (goods) the duty is added to
  voucher_id   uuid references voucher(id),         -- journal for duty and IGST
  landed_id    uuid references landed_cost(id),     -- duty added to the bill's stock value
  lines        jsonb not null,                       -- [{description, hsn, assessable, bcd_rate, sws_exempt, igst_rate, cess_rate, bcd, sws, igst, cess}]
  assessable   numeric(18,2) not null,
  bcd          numeric(18,2) not null default 0,
  sws          numeric(18,2) not null default 0,
  igst         numeric(18,2) not null default 0,
  cess         numeric(18,2) not null default 0,
  status       text not null default 'posted' check (status in ('posted', 'cancelled')),
  created_at   timestamptz not null default now()
);
create unique index bill_of_entry_no on bill_of_entry (company_id, port_code, be_no, extract(year from be_date)) where status = 'posted';
