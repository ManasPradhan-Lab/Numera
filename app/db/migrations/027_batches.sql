-- Numera 027: batches with manufacturing and expiry dates (INV-04). Stock of a batch item is held per batch.
create table if not exists batch (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  item_id     uuid not null references item(id) on delete cascade,
  batch_no    text not null,
  mfg_date    date,
  expiry_date date,
  created_at  timestamptz not null default now(),
  unique (item_id, batch_no),
  check (expiry_date is null or mfg_date is null or expiry_date >= mfg_date)
);
alter table stock_move add column if not exists batch_id uuid references batch(id) deferrable initially deferred;
create index if not exists stock_move_batch on stock_move (batch_id) where batch_id is not null;
drop index if exists stock_move_opening;
create unique index if not exists stock_move_opening on stock_move (item_id, godown_id, coalesce(batch_id, '00000000-0000-0000-0000-000000000000'::uuid)) where kind = 'opening';
