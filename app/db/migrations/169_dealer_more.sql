-- DMS-05..08 Dealer management, deeper: onboarding with KYC by an application link (DMS-05), territories and monthly targets
-- (DMS-06), dealer returns credited against the original invoices (DMS-07), dealer account, statement and payment
-- intimations booked as receipts (DMS-08).
create table dms_territory (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  code        text not null,
  name        text not null,
  level       text not null default 'area' check (level in ('zone','region','area')),
  parent_id   uuid references dms_territory(id) deferrable initially deferred,
  manager_id  uuid references salesman(id) deferrable initially deferred,
  created_at  timestamptz not null default now(),
  unique (company_id, code)
);

create table dms_dealer_area (
  dealer_id     uuid primary key references dealer(id) on delete cascade,
  territory_id  uuid not null references dms_territory(id) on delete cascade
);

create table dms_target (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references company(id) on delete cascade,
  month            date not null check (extract(day from month) = 1),
  dealer_id        uuid references dealer(id) on delete cascade,
  territory_id     uuid references dms_territory(id) on delete cascade,
  primary_value    numeric(16,2) not null default 0 check (primary_value >= 0),
  secondary_value  numeric(16,2) not null default 0 check (secondary_value >= 0),
  check ((dealer_id is null) <> (territory_id is null))
);
create unique index dms_target_dealer on dms_target (company_id, month, dealer_id) where dealer_id is not null;
create unique index dms_target_area on dms_target (company_id, month, territory_id) where territory_id is not null;

create table dealer_apply_link (
  company_id  uuid primary key references company(id) on delete cascade,
  token_hash  text not null unique,
  expires     date,
  created_at  timestamptz not null default now()
);

create table dealer_application (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,
  firm          text not null,
  person        text,
  phone         text,
  email         text,
  gstin         text,
  pan           text,
  address       text,
  city          text,
  pin           text,
  state_code    text,
  tier          text not null default 'dealer' check (tier in ('distributor','dealer','retailer')),
  territory_id  uuid references dms_territory(id) on delete set null,
  bank          jsonb,                  -- {holder, acno, ifsc, bank}
  monthly       numeric(16,2),          -- expected monthly purchase
  shop          text,                   -- owned / rented, years in trade
  status        text not null default 'submitted' check (status in ('submitted','approved','rejected')),
  reason        text,
  dealer_id     uuid references dealer(id) on delete set null,
  decided_by    uuid references app_user(id) on delete set null,
  decided_at    timestamptz,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);

create table dealer_application_doc (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references dealer_application(id) on delete cascade,
  kind            text not null check (kind in ('gst','pan','cheque','shop','other')),
  name            text not null,
  mime            text not null,
  bytes           bytea not null check (octet_length(bytes) <= 2097152),
  created_at      timestamptz not null default now()
);

create table dealer_return (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  number      text not null,
  dealer_id   uuid not null references dealer(id) on delete cascade,
  date        date not null,
  lines       jsonb not null,           -- [{item_id, item, qty, reason}]
  note        text,
  source      text not null check (source in ('link','office')),
  status      text not null default 'requested' check (status in ('requested','approved','rejected','credited')),
  reason      text,
  notes       jsonb not null default '[]', -- credit notes made: [{id, number, invoice, amount}]
  decided_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, number)
);

create table dealer_payment_note (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  number      text not null,
  dealer_id   uuid not null references dealer(id) on delete cascade,
  date        date not null,
  amount      numeric(16,2) not null check (amount > 0),
  mode        text not null check (mode in ('neft','rtgs','imps','upi','cheque','cash')),
  utr         text,
  note        text,
  source      text not null check (source in ('link','office','field')),
  status      text not null default 'reported' check (status in ('reported','booked','rejected')),
  reason      text,
  voucher_id  uuid references voucher(id) deferrable initially deferred,
  decided_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (company_id, number)
);
create unique index dealer_payment_utr on dealer_payment_note (dealer_id, utr) where utr is not null and status <> 'rejected';
