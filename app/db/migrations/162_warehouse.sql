-- WMS-01..02 Warehouse: bins inside a godown with put-away after receipt and pick lists for orders (bin quantities are a sub-ledger of
-- the godown's stock), and packing by scanning items into packages with a packing list, then dispatch confirmation.
create table bin (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  godown_id     uuid not null references godown(id) on delete cascade,
  code          text not null,                       -- A-01-03 (aisle-rack-level)
  zone          text,
  kind          text not null default 'rack' check (kind in ('rack','floor','bulk','cold','quarantine')),
  capacity      numeric(14,3),                       -- base units, any item
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  unique (godown_id, code)
);
create table bin_move (
  id            bigint generated always as identity primary key,
  company_id    uuid not null references company(id) on delete cascade,
  bin_id        uuid not null references bin(id) on delete cascade,
  item_id       uuid not null references item(id) on delete cascade,
  qty           numeric(18,3) not null check (qty <> 0),      -- base units: + put away, - picked or moved out
  kind          text not null check (kind in ('putaway','pick','move','adjust')),
  ref           text,                                -- pick list or note
  at            timestamp not null,                  -- IST wall-clock
  by_user       text
);
create index bin_move_item on bin_move (company_id, item_id, bin_id);

create table pick_list (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,                       -- PL/0001
  date          date not null,
  godown_id     uuid not null references godown(id) deferrable initially deferred,
  trade_doc_id  uuid references trade_doc(id) deferrable initially deferred,   -- sales order
  voucher_id    uuid references voucher(id) deferrable initially deferred,     -- or sales invoice
  party_id      uuid references ledger(id) deferrable initially deferred,
  picker        text,
  status        text not null default 'open' check (status in ('open','picked','packed','dispatched','cancelled')),
  lines         jsonb not null,                      -- [{item_id, item, qty, picked:[{bin_id, bin, qty}]}]
  picked_at     timestamp,
  packed_at     timestamp,
  dispatched_at timestamp,
  dispatch_ref  text,
  cancel_reason text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);
create table package (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  pick_list_id  uuid not null references pick_list(id) on delete cascade,
  seq           int not null,
  lines         jsonb not null default '[]',          -- [{item_id, item, qty}]
  weight_kg     numeric(10,2),
  dims          text,
  closed        boolean not null default false,
  unique (pick_list_id, seq)
);
