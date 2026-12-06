-- Numera 034: promises to pay from customers (collections dashboard, SAL-15). Kept or broken is worked out from receipts, not stored.
create table if not exists payment_promise (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  ledger_id   uuid not null references ledger(id) on delete cascade,
  promised_on date not null,
  pay_by      date not null,
  amount      numeric(18,2) not null check (amount > 0),
  note        text,
  withdrawn   boolean not null default false,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  check (pay_by >= promised_on)
);
create index if not exists payment_promise_ledger on payment_promise (company_id, ledger_id, pay_by);
