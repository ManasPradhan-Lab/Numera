-- TRD-01..07 TReDS invoice discounting (module "treds", Finance › TReDS, migrations 1500-1549).
-- RBI's Trade Receivables Discounting System (RXIL, M1xchange, Invoicemart, C2treds, DTX): the company's registrations as
-- seller (MSME) or buyer, factoring units made from its sales invoices and the bids financiers place on them, financing
-- posted without recourse (the invoice is settled, the discount and platform charges are costs), and as a buyer the
-- factoring units its MSME suppliers raise, accepted and paid to the platform on the due date. Self-contained (trd_* tables);
-- foreign keys to other company tables are deferrable, so company backup and restore can put rows back in any order.

create table trd_platform (                      -- a registration on one TReDS platform
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  platform      text not null check (platform in ('RXIL','M1XCHANGE','INVOICEMART','C2TREDS','DTX')),
  role          text not null default 'seller' check (role in ('seller','buyer','both')),
  reg_no        text,                                            -- entity code on the platform
  registered_on date,
  bank_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,   -- designated settlement account
  annual_fee    numeric(14,2) not null default 0 check (annual_fee >= 0),
  fee_pct       numeric(6,4) not null default 0 check (fee_pct between 0 and 5),              -- platform charge % of the FU, per transaction
  fee_min       numeric(14,2) not null default 0 check (fee_min >= 0),
  renew_on      date,
  status        text not null default 'active' check (status in ('applied','active','suspended','closed')),
  note          text,
  created_at    timestamptz not null default now(),
  unique (company_id, platform)
);

create table trd_counterparty (                  -- buyers (for us as seller) and suppliers (for us as buyer) found on TReDS
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  ledger_id     uuid not null references ledger(id) on delete cascade deferrable initially deferred,
  platform_id   uuid not null references trd_platform(id) on delete cascade,
  side          text not null check (side in ('buyer','supplier')),
  code          text,                                            -- their code on the platform
  limit_amount  numeric(18,2),                                   -- buyer limit financiers have set on the platform
  max_days      int not null default 180 check (max_days between 1 and 365),
  created_at    timestamptz not null default now(),
  unique (company_id, ledger_id, platform_id)
);

create table trd_setting (
  company_id    uuid primary key references company(id) on delete cascade,
  discount_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,  -- Discount on TReDS (finance cost)
  charges_ledger_id  uuid references ledger(id) on delete set null deferrable initially deferred,  -- TReDS Platform Charges
  gst_ledger_id      uuid references ledger(id) on delete set null deferrable initially deferred,  -- GST on platform charges (ITC to check)
  payable_ledger_id  uuid references ledger(id) on delete set null deferrable initially deferred,  -- buyer side: TReDS dues payable
  gst_on_fee    numeric(5,2) not null default 18,
  mandate_turnover numeric(18,2) not null default 2500000000,    -- ₹250 crore: companies above must be on TReDS as buyer
  updated_at    timestamptz not null default now()
);

create table trd_unit (                          -- a factoring unit: one or more invoices of one counterparty on one platform
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,                                   -- FU/0001 (sell) or FB/0001 (buy)
  side          text not null check (side in ('sell','buy')),    -- sell: our invoices to a buyer; buy: our supplier's invoices on us
  platform_id   uuid not null references trd_platform(id) on delete restrict,
  party_ledger_id uuid not null references ledger(id) on delete restrict deferrable initially deferred,
  platform_ref  text,                                            -- FU id on the platform
  amount        numeric(18,2) not null check (amount > 0),
  invoice_date  date not null,
  due_date      date not null,
  status        text not null default 'draft' check (status in ('draft','uploaded','accepted','financed','settled','rejected','expired','cancelled')),
  uploaded_on   date,
  accepted_on   date,
  financed_on   date,
  financier     text,
  rate          numeric(7,4),                                    -- discount % a year of the accepted bid
  discount      numeric(18,2) not null default 0,
  charges       numeric(18,2) not null default 0,
  charges_gst   numeric(18,2) not null default 0,
  net           numeric(18,2) not null default 0,
  voucher_id    uuid references voucher(id) on delete set null deferrable initially deferred,     -- financing (sell) / moved to TReDS (buy)
  paid_voucher_id uuid references voucher(id) on delete set null deferrable initially deferred, -- buy: paid to the platform on due date
  settled_on    date,
  reason        text,
  note          text,
  created_by    uuid references app_user(id) on delete set null deferrable initially deferred,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (company_id, number),
  check (due_date >= invoice_date)
);
create index trd_unit_due on trd_unit (company_id, status, due_date);

create table trd_unit_bill (                     -- the invoices (bills) in a unit
  unit_id       uuid not null references trd_unit(id) on delete cascade,
  bill_name     text not null,
  bill_date     date,
  amount        numeric(18,2) not null check (amount > 0),
  primary key (unit_id, bill_name)
);

create table trd_bid (                           -- bids financiers place on our sell units
  id            uuid primary key default gen_random_uuid(),
  unit_id       uuid not null references trd_unit(id) on delete cascade,
  financier     text not null,
  rate          numeric(7,4) not null check (rate > 0 and rate < 50),
  fee           numeric(14,2) not null default 0 check (fee >= 0),   -- financier's own processing fee, if any
  valid_to      date,
  status        text not null default 'open' check (status in ('open','accepted','lapsed','withdrawn')),
  created_at    timestamptz not null default now()
);
create index trd_bid_unit on trd_bid (unit_id);
