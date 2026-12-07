-- VMS-06 Reverse e-auctions: suppliers bid prices down in a live time window, from their vendor portal login.
create table if not exists vms_auction (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,
  title        text not null,
  tender_id    uuid references vms_tender(id) on delete set null,   -- started from a tender's qualified bidders
  lines        jsonb not null,                 -- [{item_id, item, qty, uqc}]
  ceiling      numeric(18,2) not null check (ceiling > 0),           -- highest lot total accepted (start price)
  dec_type     text not null default 'pct' check (dec_type in ('pct','amount')),
  dec_value    numeric(18,2) not null check (dec_value > 0),         -- each new bid at least this much below the bidder's own last bid
  show_l1      boolean not null default false,                       -- bidders see the lowest price, not only their rank
  start_at     timestamptz not null,
  end_at       timestamptz not null,
  extend_mins  int not null default 5 check (extend_mins between 0 and 30),
  max_ext      int not null default 10 check (max_ext between 0 and 50),
  ext_count    int not null default 0,
  status       text not null default 'draft' check (status in ('draft','published','awarded','cancelled')),
  awarded_to   uuid references ledger(id) on delete set null,
  order_id     uuid references trade_doc(id) on delete set null,
  award_note   text,
  cancel_note  text,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (company_id, number),
  check (end_at > start_at)
);

create table if not exists vms_auction_bidder (
  auction_id   uuid not null references vms_auction(id) on delete cascade,
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade,
  primary key (auction_id, ledger_id)
);

-- Every bid is kept (append-only): the history is the audit of the auction.
create table if not exists vms_auction_bid (
  id           uuid primary key default gen_random_uuid(),
  auction_id   uuid not null references vms_auction(id) on delete cascade,
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade,
  total        numeric(18,2) not null check (total > 0),
  rates        jsonb not null,
  at           timestamptz not null default clock_timestamp(),
  by_email     text,
  extended_to  timestamptz
);
create index if not exists vms_auction_bid_auction on vms_auction_bid (auction_id, at);
create or replace function vms_auction_bid_frozen() returns trigger language plpgsql as $$ begin raise exception 'Auction bids cannot be changed or deleted'; end $$;
drop trigger if exists vms_auction_bid_frozen on vms_auction_bid;
create trigger vms_auction_bid_frozen before update or delete on vms_auction_bid for each row when (pg_trigger_depth() = 0) execute function vms_auction_bid_frozen();
