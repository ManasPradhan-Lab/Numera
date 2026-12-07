-- Numera 168: VPT-01..04 vendor portal with its own sign-in. A supplier's staff sign in with e-mail and password (not the
-- business's user list) and see only their own account: purchase orders to accept, dispatch notices to send, bills and
-- payments with remittance details, queries, bank and contact changes for the buyer to approve, and balance confirmations.
create table if not exists vendor_login (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  ledger_id     uuid not null references ledger(id) deferrable initially deferred,
  email         text not null,
  name          text not null,
  is_admin      boolean not null default false,         -- may add and remove the supplier's own users
  password_hash text,
  invite_hash   text unique,                            -- one-time link to set the password
  invite_expires timestamptz,
  status        text not null default 'active' check (status in ('active','disabled')),
  failed        int not null default 0,
  locked_until  timestamptz,
  last_login_at timestamptz,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, email)
);
create index if not exists vendor_login_ledger on vendor_login (company_id, ledger_id);

create table if not exists vendor_session (
  token_hash   text primary key,
  login_id     uuid not null references vendor_login(id) on delete cascade,
  expires_at   timestamptz not null,
  last_seen_at timestamptz not null default now(),
  revoked_at   timestamptz
);

-- PO acknowledgement by the supplier: accept (with the date they promise), or decline with a reason.
create table if not exists po_ack (
  po_id        uuid primary key references trade_doc(id) deferrable initially deferred,
  company_id   uuid not null references company(id) on delete cascade,
  status       text not null check (status in ('accepted','declined')),
  promised_on  date,
  note         text,
  login_id     uuid references vendor_login(id) on delete set null,
  at           timestamptz not null default now()
);

-- Advance shipping notice: what the supplier has dispatched against a PO.
create table if not exists vendor_asn (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) deferrable initially deferred,
  number       text not null,
  po_id        uuid not null references trade_doc(id) deferrable initially deferred,
  ship_date    date not null,
  expected_on  date,
  invoice_no   text,
  vehicle_no   text,
  transporter  text,
  lr_no        text,
  eway_bill    text,
  lines        jsonb not null,                          -- [{line_no, item_id, item, qty, uqc}]
  status       text not null default 'sent' check (status in ('sent','received','cancelled')),
  grn_id       uuid references trade_doc(id) deferrable initially deferred,
  login_id     uuid references vendor_login(id) on delete set null,
  note         text,
  created_at   timestamptz not null default now(),
  unique (company_id, number)
);
create index if not exists vendor_asn_open on vendor_asn (company_id, status);

-- Queries from the supplier about a bill, payment or order, answered by the buyer.
create table if not exists vendor_query (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) deferrable initially deferred,
  number       text not null,
  about        text not null check (about in ('payment','bill','order','tds','other')),
  ref          text,
  subject      text not null,
  status       text not null default 'open' check (status in ('open','answered','closed')),
  messages     jsonb not null default '[]',            -- [{by: 'vendor'|'buyer', name, at, text}]
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (company_id, number)
);

-- Changes the supplier asks for (bank account, contact, address, MSME); applied only when the buyer approves.
create table if not exists vendor_change (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) deferrable initially deferred,
  kind         text not null check (kind in ('bank','contact','msme')),
  data         jsonb not null,
  before       jsonb,
  doc_id       uuid references vendor_doc(id) on delete set null,
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  reason       text,
  login_id     uuid references vendor_login(id) on delete set null,
  decided_by   uuid references app_user(id) on delete set null,
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);
create unique index if not exists vendor_change_one on vendor_change (company_id, ledger_id, kind) where status = 'pending';

-- Balance confirmation: the buyer asks the supplier to confirm the balance as on a date.
create table if not exists vendor_balance_conf (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  ledger_id     uuid not null references ledger(id) deferrable initially deferred,
  as_on         date not null,
  our_balance   numeric(16,2) not null,                 -- what we owe them (+) or they owe us (-)
  status        text not null default 'sent' check (status in ('sent','confirmed','disputed')),
  their_balance numeric(16,2),
  note          text,
  login_id      uuid references vendor_login(id) on delete set null,
  responded_at  timestamptz,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, ledger_id, as_on)
);
