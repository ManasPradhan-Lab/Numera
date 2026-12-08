-- ECM-01..10 eCommerce sync: marketplace and web-store channels (Amazon, Flipkart, Meesho, Shopify, WooCommerce, any other by
-- report upload), channel SKUs mapped to items, orders posted as GST sales invoices, stock pushed to channels, returns and RTO
-- with credit notes and damage claims, payout (settlement) reports matched to orders and posted as one journal, and the GST TCS
-- (CGST s.52) and income-tax TDS (s.393(1), earlier 194-O) deducted by operators reconciled to the books and the portal.
-- Self-contained (ecom_* tables); links to ledgers, items, godowns and vouchers are optional columns, so the module can be sold
-- alone, in a bundle or inside the full ERP. Every foreign key between company tables is deferrable (backup and restore).

create table ecom_channel (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  kind            text not null check (kind in ('amazon','flipkart','meesho','shopify','woocommerce','other')),
  name            text not null,
  mode            text not null default 'test' check (mode in ('test','upload','live')),   -- test: built-in sample adapter; upload: reports only; live: channel API
  seller_id       text,                                   -- seller / merchant / store id on the channel
  store_url       text,                                   -- Shopify or WooCommerce shop address
  secrets         jsonb not null default '{}'::jsonb,     -- API keys (never sent back to the browser, only "set" / "not set")
  operator_gstin  text check (operator_gstin is null or operator_gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),  -- e-commerce operator's GSTIN in our state (who deducts TCS)
  operator_tan    text check (operator_tan is null or operator_tan ~ '^[A-Z]{4}[0-9]{5}[A-Z]$'),
  ledger_id       uuid references ledger(id) on delete set null deferrable initially deferred,      -- receivable from the channel (Sundry Debtors)
  bank_ledger_id  uuid references ledger(id) on delete set null deferrable initially deferred,      -- where payouts land
  godown_id       uuid references godown(id) on delete set null deferrable initially deferred,      -- channel's own warehouse (FBA, Flipkart Smart); null = our godowns
  buffer_pct      numeric(5,2) not null default 0 check (buffer_pct between 0 and 90),
  buffer_qty      numeric(12,3) not null default 0 check (buffer_qty >= 0),
  commission_pct  numeric(5,2) check (commission_pct is null or commission_pct between 0 and 60),  -- rate card, for the fee check
  fixed_fee       numeric(10,2) check (fixed_fee is null or fixed_fee >= 0),
  settle_days     int not null default 15 check (settle_days between 1 and 120),                  -- payout expected within
  auto_sync       boolean not null default false,
  auto_post       boolean not null default false,          -- post shipped orders as invoices on each sync
  active          boolean not null default true,
  last_sync_at    timestamptz,
  created_at      timestamptz not null default now(),
  unique (company_id, name)
);

create table ecom_listing (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  channel_id     uuid not null references ecom_channel(id) on delete cascade deferrable initially deferred,
  sku            text not null,
  title          text,
  item_id        uuid references item(id) on delete set null deferrable initially deferred,   -- single item ...
  pack_qty       numeric(12,3) not null default 1 check (pack_qty > 0),                        -- ... in a pack of n
  combo          jsonb,                                                                         -- or several items: [{item_id, qty}]
  price          numeric(14,2),
  active         boolean not null default true,
  pushed_qty     numeric(12,3),
  pushed_at      timestamptz,
  created_at     timestamptz not null default now(),
  unique (channel_id, sku)
);

create table ecom_order (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  channel_id   uuid not null references ecom_channel(id) on delete cascade deferrable initially deferred,
  order_no     text not null,
  order_date   date not null,
  status       text not null default 'new' check (status in ('new','shipped','delivered','cancelled','returned','rto')),
  fulfilment   text not null default 'seller' check (fulfilment in ('seller','channel')),
  buyer        text,
  ship_state   text,              -- GST state code of the delivery address: the place of supply
  ship_city    text,
  ship_pin     text,
  total        numeric(14,2) not null default 0,   -- what the buyer paid, GST included
  taxable      numeric(14,2) not null default 0,
  tax          numeric(14,2) not null default 0,
  invoice_id   uuid references voucher(id) on delete set null deferrable initially deferred,
  posted_at    timestamptz,
  source       text not null default 'test' check (source in ('test','upload','api','manual')),
  note         text,
  created_at   timestamptz not null default now(),
  unique (company_id, channel_id, order_no)
);
create index ecom_order_date on ecom_order (company_id, order_date);

create table ecom_order_line (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  order_id    uuid not null references ecom_order(id) on delete cascade deferrable initially deferred,
  line_no     int not null,
  sku         text not null,
  listing_id  uuid references ecom_listing(id) on delete set null deferrable initially deferred,
  qty         numeric(12,3) not null check (qty > 0),
  amount      numeric(14,2) not null default 0,    -- line total paid, GST included (after channel discounts)
  gst_rate    numeric(5,2),
  taxable     numeric(14,2),
  tax         numeric(14,2),
  inv_lines   jsonb,               -- invoice lines made from it: [{line_no, per}] (per = units of that item in one unit sold)
  unique (order_id, line_no)
);

create table ecom_return (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  channel_id     uuid not null references ecom_channel(id) on delete cascade deferrable initially deferred,
  order_id       uuid not null references ecom_order(id) on delete cascade deferrable initially deferred,
  number         text not null,
  kind           text not null default 'customer' check (kind in ('customer','rto')),   -- buyer returned it / courier brought it back undelivered
  date           date not null,
  status         text not null default 'expected' check (status in ('expected','received','credited','cancelled')),
  reason         text,
  lines          jsonb not null default '[]'::jsonb,       -- [{line_no, qty, condition: good|damaged|wrong|missing}]
  received_on    date,
  credit_note_id uuid references voucher(id) on delete set null deferrable initially deferred,
  claim_amount   numeric(14,2) not null default 0,
  claim_status   text not null default 'none' check (claim_status in ('none','raised','approved','paid','rejected')),
  claim_ref      text,
  created_at     timestamptz not null default now(),
  unique (company_id, number)
);

create table ecom_settlement (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  channel_id   uuid not null references ecom_channel(id) on delete cascade deferrable initially deferred,
  ref          text not null,                -- the channel's settlement / payout id
  date         date not null,                -- deposit date
  period_from  date,
  period_to    date,
  payout       numeric(14,2) not null,       -- amount the channel says it paid
  status       text not null default 'draft' check (status in ('draft','posted')),
  voucher_id   uuid references voucher(id) on delete set null deferrable initially deferred,
  source       text not null default 'upload' check (source in ('test','upload','api')),
  created_at   timestamptz not null default now(),
  unique (company_id, channel_id, ref)
);

create table ecom_settlement_line (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  settlement_id  uuid not null references ecom_settlement(id) on delete cascade deferrable initially deferred,
  order_no       text,
  order_id       uuid references ecom_order(id) on delete set null deferrable initially deferred,
  kind           text not null check (kind in ('sale','refund','commission','fixed_fee','shipping','other_fee','tcs','tds','reimbursement','adjustment')),
  amount         numeric(14,2) not null,      -- + paid to us, - kept by the channel
  gst            numeric(14,2) not null default 0,   -- GST inside a fee (input credit from the channel's invoice)
  note           text
);
create index ecom_sl_order on ecom_settlement_line (company_id, order_no);

-- TCS (GST) and TDS (income tax) the operators report against us: GSTR-8 / "TCS credit received" on the GST portal, Form 26AS / AIS.
create table ecom_tax_credit (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  kind         text not null check (kind in ('gst_tcs','it_tds')),
  operator     text not null,              -- GSTIN for TCS, TAN for TDS
  month        date not null,              -- first day of the month
  taxable      numeric(14,2) not null default 0,   -- net value the operator reported
  amount       numeric(14,2) not null,
  status       text not null default 'pending' check (status in ('pending','accepted','rejected','claimed')),
  claim_voucher_id uuid references voucher(id) on delete set null deferrable initially deferred,
  source       text not null default 'upload' check (source in ('upload','manual')),
  created_at   timestamptz not null default now(),
  unique (company_id, kind, operator, month)
);

create table ecom_sync_log (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  channel_id  uuid references ecom_channel(id) on delete cascade deferrable initially deferred,
  at          timestamptz not null default now(),
  what        text not null check (what in ('orders','stock','returns','settlements','connect')),
  ok          boolean not null default true,
  count       int not null default 0,
  message     text
);
create index ecom_sync_log_c on ecom_sync_log (company_id, at desc);
