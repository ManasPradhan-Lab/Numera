-- Numera 084: SAL-13 customer portal. A customer opens a private link (no sign-in) to see their invoices, statement and
-- what is due, pay by UPI, and tell the business they have paid. Only a hash of the link's token is stored.
create table if not exists portal_link (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade,
  token_hash   text not null unique,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_on   date not null,
  revoked_at   timestamptz,
  last_seen_at timestamptz,
  views        integer not null default 0
);
create index if not exists portal_link_ledger on portal_link (company_id, ledger_id);
create table if not exists portal_notice (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  link_id     uuid references portal_link(id) on delete set null,
  ledger_id   uuid not null references ledger(id) on delete cascade,
  bill_name   text,
  amount      numeric(16,2) not null check (amount > 0),
  paid_on     date not null,
  mode        text not null default 'upi' check (mode in ('upi','neft','rtgs','imps','cheque','cash','other')),
  utr         text,
  note        text,
  status      text not null default 'new' check (status in ('new','posted','rejected')),
  voucher_id  uuid references voucher(id) on delete set null,
  checked_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists portal_notice_open on portal_notice (company_id, status);
