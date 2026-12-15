-- FLW-04 Bill to / Ship to: delivery addresses kept on a customer or supplier (Rule 46: the address of delivery when it differs
-- from the place of supply; e-invoice ShipDtls; e-way bill "Bill to - Ship to"). The invoice or order keeps a copy in doc.ship_to.
create table party_address (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) on delete cascade,
  label       text not null,                            -- "Pune site", "Godown 2"
  name        text,                                     -- consignee name when it is not the party itself
  gstin       text,                                     -- consignee GSTIN (blank: unregistered or same as the party)
  line1       text not null,
  line2       text,
  city        text not null,
  pin         text not null check (pin ~ '^[1-9][0-9]{5}$'),
  state_code  char(2) not null references state(code),
  phone       text,
  is_default  boolean not null default false,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (ledger_id, label)
);
create index party_address_ledger on party_address (company_id, ledger_id) where active;
create unique index party_address_one_default on party_address (ledger_id) where is_default and active;
