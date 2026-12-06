-- Stock movements and item lines of sales and purchase documents.
create table if not exists stock_move (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  voucher_id  uuid references voucher(id) on delete cascade,     -- null for opening stock
  line_no     int,
  item_id     uuid not null references item(id),
  godown_id   uuid not null references godown(id),
  date        date not null,
  qty         numeric(18,3) not null check (qty <> 0),           -- in base unit: + in, - out
  value       numeric(18,2),                                     -- cost of goods coming in (opening, purchases); null for goods going out
  kind        text not null check (kind in ('opening','purchase','sale','sales_return','purchase_return','transfer','adjust')),
  created_at  timestamptz not null default now()
);
create index if not exists stock_move_item on stock_move (company_id, item_id, date);
create unique index if not exists stock_move_opening on stock_move (item_id, godown_id) where kind = 'opening';

-- Item lines of an invoice or bill (the voucher keeps the accounting lines).
create table if not exists voucher_item (
  voucher_id  uuid not null references voucher(id) on delete cascade,
  line_no     int not null,
  item_id     uuid not null references item(id),
  description text,
  hsn         text,
  godown_id   uuid references godown(id),
  qty         numeric(18,3) not null check (qty > 0),
  uqc         text not null references uqc(code),
  factor      numeric(18,6) not null default 1,
  rate        numeric(18,4) not null check (rate >= 0),
  discount_pct numeric(6,3) not null default 0 check (discount_pct >= 0 and discount_pct <= 100),
  taxable     numeric(18,2) not null,
  gst_rate    numeric(5,2) not null,
  cgst        numeric(18,2) not null default 0,
  sgst        numeric(18,2) not null default 0,
  igst        numeric(18,2) not null default 0,
  cess        numeric(18,2) not null default 0,
  primary key (voucher_id, line_no)
);

-- Invoice-level details kept as issued (party GSTIN, address, due date, place of supply, reverse charge).
alter table voucher add column if not exists doc jsonb;
