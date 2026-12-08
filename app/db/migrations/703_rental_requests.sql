-- RNT-08 Customer self-service: a public booking request page per company, and requests from the customer portal
-- (new hire, pickup, extend). The team turns a booking request into a quote; the others are acted on from the booking.
alter table rent_setting add column page_key text unique;               -- random key of the public page #/rent-book/<key>
alter table rent_setting add column page_on boolean not null default false;
alter table rent_setting add column page_intro text;

create table rent_request (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,                                            -- RRQ/0001
  kind         text not null check (kind in ('booking','pickup','extend')),
  source       text not null check (source in ('page','portal')),
  status       text not null default 'new' check (status in ('new','done','declined','withdrawn')),
  ledger_id    uuid references ledger(id) on delete set null deferrable initially deferred,   -- known customer (portal)
  booking_id   uuid references rent_booking(id) on delete set null deferrable initially deferred, -- pickup / extend
  name         text, contact_name text, phone text, email text, gstin text, state_code text references state(code),
  site         text, site_address text,
  start_on     date, end_on date,
  lines        jsonb not null default '[]',                              -- [{rent_item_id, qty}]
  note         text,
  reply        text,                                                     -- what the team told the customer
  result_booking_id uuid references rent_booking(id) on delete set null deferrable initially deferred,
  handled_by   uuid references app_user(id) on delete set null,
  handled_at   timestamptz,
  created_at   timestamptz not null default now(),
  unique (company_id, number)
);
create index rent_request_co on rent_request (company_id, status, created_at);
