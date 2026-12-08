-- Numera 1150: CPT-01..08 full customer portal (Sales › Customer Portal). Customer contacts sign in with e-mail and password
-- (separate from the business's users), see invoices, statement, ageing, pay online through a payment gateway (test mode
-- built in), accept or decline quotations, upload Form 16A for TDS they deducted, confirm balances and raise disputes; the
-- same sign-in shows their subscriptions, rental hires and helpdesk tickets when those modules are on.
-- This file sorts before 115_* on a fresh database, so it refers only to tables made before 090 (company, ledger, app_user,
-- voucher, trade_doc, portal_link).

-- Settings of the portal per company
create table if not exists cp_setting (
  company_id      uuid primary key references company(id) on delete cascade,
  portal_on       boolean not null default true,
  show_quotes     boolean not null default true,
  show_orders     boolean not null default true,
  allow_disputes  boolean not null default true,
  allow_tds       boolean not null default true,
  pay_on          boolean not null default true,
  gateway         text not null default 'test' check (gateway in ('test','razorpay')),
  key_id          text,                               -- gateway key id (public)
  key_secret      bytea,                              -- sealed (AES-256-GCM) with the server secret
  webhook_secret  bytea,                              -- sealed
  hook_key        text unique,                        -- path key of the webhook URL
  clearing_ledger uuid references ledger(id) on delete set null deferrable initially deferred,   -- where gateway money lands (bank or "Gateway Clearing")
  fee_ledger      uuid references ledger(id) on delete set null deferrable initially deferred,   -- gateway charges (expense)
  fee_pct         numeric(5,2) not null default 2 check (fee_pct >= 0 and fee_pct <= 10),         -- test-mode charges, and an estimate shown to staff
  min_pay         numeric(12,2) not null default 1 check (min_pay >= 1),
  welcome         text,
  updated_at      timestamptz not null default now()
);

-- Customer sign-ins (one row per person per company)
create table if not exists cp_login (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  ledger_id      uuid not null references ledger(id) deferrable initially deferred,
  email          text not null,
  name           text not null,
  phone          text,
  is_admin       boolean not null default false,        -- may add and remove the customer's own colleagues
  password_hash  text,
  invite_hash    text unique,
  invite_expires timestamptz,
  status         text not null default 'active' check (status in ('active','disabled')),
  failed         int not null default 0,
  locked_until   timestamptz,
  last_login_at  timestamptz,
  created_by     uuid references app_user(id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (company_id, email)
);
create index if not exists cp_login_ledger on cp_login (company_id, ledger_id);

create table if not exists cp_session (
  token_hash   text primary key,
  login_id     uuid not null references cp_login(id) on delete cascade,
  link_id      uuid references portal_link(id) on delete cascade,   -- the session's own portal link (subscriptions and rentals reuse it)
  expires_at   timestamptz not null,
  last_seen_at timestamptz not null default now(),
  revoked_at   timestamptz
);
-- A session link is not one of the links staff make (PRT1) and making a new link does not withdraw it.
alter table portal_link add column if not exists session boolean not null default false;

-- What the customer did on the portal (activity log for staff)
create table if not exists cp_event (
  id         bigserial primary key,
  company_id uuid not null references company(id) on delete cascade,
  ledger_id  uuid references ledger(id) on delete cascade,
  login_id   uuid references cp_login(id) on delete set null,
  what       text not null,                -- sign_in, invoice, pdf, statement, pay, quote_accept, ...
  ref        text,
  at         timestamptz not null default now()
);
create index if not exists cp_event_company on cp_event (company_id, at desc);

-- CPT-03 online payments through the gateway
create table if not exists cp_payment (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) deferrable initially deferred,
  login_id     uuid references cp_login(id) on delete set null,
  number       text not null,
  gateway      text not null,
  order_id     text not null,
  payment_id   text,
  amount       numeric(16,2) not null check (amount > 0),
  fee          numeric(16,2) not null default 0,
  bills        jsonb not null default '[]',          -- [{bill, amount}] (empty = on account)
  status       text not null default 'created' check (status in ('created','paid','failed','posted','refunded')),
  method       text,                                 -- upi, card, netbanking (from the gateway)
  error        text,
  voucher_id   uuid references voucher(id) on delete set null,
  created_at   timestamptz not null default now(),
  paid_at      timestamptz,
  unique (company_id, number),
  unique (gateway, order_id)
);
create index if not exists cp_payment_open on cp_payment (company_id, status);
create table if not exists cp_webhook (
  id          bigserial primary key,
  company_id  uuid references company(id) on delete cascade,
  event_id    text,
  ok          boolean not null,
  note        text,
  at          timestamptz not null default now(),
  unique (company_id, event_id)
);

-- CPT-04 the customer's answer on a quotation, and reorder requests
create table if not exists cp_quote_reply (
  doc_id       uuid primary key references trade_doc(id) on delete cascade deferrable initially deferred,
  company_id   uuid not null references company(id) on delete cascade,
  status       text not null check (status in ('accepted','declined','changes')),
  signed_name  text,
  po_number    text,
  note         text,
  login_id     uuid references cp_login(id) on delete set null,
  at           timestamptz not null default now(),
  order_id     uuid references trade_doc(id) on delete set null deferrable initially deferred,   -- sales order made from it
  seen_by      uuid references app_user(id) on delete set null,
  seen_at      timestamptz
);
create table if not exists cp_reorder (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) deferrable initially deferred,
  login_id    uuid references cp_login(id) on delete set null,
  number      text not null,
  from_doc_id uuid references trade_doc(id) on delete set null deferrable initially deferred,
  lines       jsonb not null,                       -- [{item_id, item, qty, uqc}]
  note        text,
  status      text not null default 'new' check (status in ('new','quoted','declined','withdrawn')),
  quote_id    uuid references trade_doc(id) on delete set null deferrable initially deferred,
  reply       text,
  created_at  timestamptz not null default now(),
  unique (company_id, number)
);

-- CPT-05 Form 16A for TDS the customer deducted, balance confirmations, documents both ways
create table if not exists cp_tds (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) deferrable initially deferred,
  login_id     uuid references cp_login(id) on delete set null,
  number       text not null,
  fy           text not null,                       -- 2026-27
  quarter      text not null check (quarter in ('Q1','Q2','Q3','Q4')),
  cert_no      text not null,
  tan          text,
  section      text,
  amount_paid  numeric(16,2) not null default 0 check (amount_paid >= 0),   -- amount credited / paid in the certificate
  tds          numeric(16,2) not null check (tds > 0),
  bills        jsonb not null default '[]',          -- [{bill, tds}] the customer says the TDS is on
  file_name    text,
  file_mime    text,
  file         bytea,
  status       text not null default 'new' check (status in ('new','booked','rejected')),
  reason       text,
  voucher_id   uuid references voucher(id) on delete set null,
  checked_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (company_id, number),
  unique (company_id, ledger_id, cert_no)
);
create table if not exists cp_confirm (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  ledger_id     uuid not null references ledger(id) deferrable initially deferred,
  as_on         date not null,
  our_balance   numeric(16,2) not null,             -- what the customer owes us (negative = we owe them)
  status        text not null default 'sent' check (status in ('sent','confirmed','disputed','withdrawn')),
  their_balance numeric(16,2),
  note          text,
  login_id      uuid references cp_login(id) on delete set null,
  sent_by       uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  answered_at   timestamptz
);
create index if not exists cp_confirm_ledger on cp_confirm (company_id, ledger_id);
create table if not exists cp_doc (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid references ledger(id) on delete cascade,        -- null = shared with every customer
  direction   text not null check (direction in ('to_customer','from_customer')),
  title       text not null,
  kind        text not null default 'other' check (kind in ('price_list','agreement','po','gst','pan','catalogue','other')),
  file_name   text not null,
  file_mime   text not null,
  file        bytea not null,
  login_id    uuid references cp_login(id) on delete set null,
  user_id     uuid references app_user(id) on delete set null,
  seen        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists cp_doc_ledger on cp_doc (company_id, ledger_id);

-- CPT-06 disputes on invoices
create table if not exists cp_dispute (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) deferrable initially deferred,
  login_id    uuid references cp_login(id) on delete set null,
  number      text not null,
  voucher_id  uuid references voucher(id) on delete set null,
  bill_name   text not null,
  reason      text not null check (reason in ('short_supply','rate','damaged','quality','tax','duplicate','not_ordered','other')),
  amount      numeric(16,2) not null check (amount > 0),
  status      text not null default 'open' check (status in ('open','answered','resolved','rejected','withdrawn')),
  outcome     text,
  credit_id   uuid references voucher(id) on delete set null,   -- credit note that settled it
  messages    jsonb not null default '[]',                     -- [{by: customer|staff, name, text, at}]
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  closed_at   timestamptz,
  unique (company_id, number)
);
create index if not exists cp_dispute_open on cp_dispute (company_id, status);
