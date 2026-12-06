-- Numera 030: landed cost (LC01). Freight, duty, clearing and similar costs booked on another voucher are added to the stock value of goods on purchase bills.
-- The extra value sits in stock_move.landed so that re-valuing a goods receipt from its bill does not wipe it.
alter table stock_move add column if not exists landed numeric(18,2) not null default 0;
create table if not exists landed_cost (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references company(id) on delete cascade,
  number            text not null,
  date              date not null,
  source_voucher_id uuid references voucher(id) deferrable initially deferred,  -- the freight / duty / clearing bill or payment, if entered
  description       text not null,
  amount            numeric(18,2) not null check (amount > 0),
  basis             text not null check (basis in ('value','qty','manual')),
  status            text not null default 'posted' check (status in ('posted','cancelled')),
  cancel_reason     text,
  created_by        uuid references app_user(id) on delete set null,
  created_at        timestamptz not null default now(),
  unique (company_id, number)
);
create table if not exists landed_cost_line (
  landed_cost_id uuid not null references landed_cost(id) on delete cascade,
  voucher_id     uuid not null references voucher(id) deferrable initially deferred,   -- the purchase bill
  line_no        int not null,
  amount         numeric(18,2) not null,
  primary key (landed_cost_id, voucher_id, line_no)
);
create index if not exists landed_cost_line_voucher on landed_cost_line (voucher_id);
