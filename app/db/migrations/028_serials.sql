-- Numera 028: serial numbers (INV-05). Each serial is one unit; its movements link to the stock movements that carried it.
create table if not exists serial (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  item_id     uuid not null references item(id) on delete cascade,
  serial_no   text not null,
  created_at  timestamptz not null default now(),
  unique (item_id, serial_no)
);
create index if not exists serial_no_lookup on serial (company_id, serial_no);
create table if not exists serial_move (
  stock_move_id uuid not null references stock_move(id) on delete cascade,
  serial_id     uuid not null references serial(id) on delete cascade deferrable initially deferred,
  primary key (stock_move_id, serial_id)
);
alter table item add column if not exists warranty_months int check (warranty_months is null or warranty_months between 0 and 240);
