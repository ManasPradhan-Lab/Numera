-- VMS-07 Payment runs: a proposal of supplier bills to pay (MSME first, held bills and blocked suppliers out, cash limit,
-- advances adjusted), approved by a second person, which makes the payment vouchers and the e-payment batch.
create table if not exists vms_pay_run (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  number         text not null,
  date           date not null,                         -- payment date
  due_by         date not null,                         -- bills due up to this date
  bank_ledger_id uuid not null references ledger(id),
  mode           text not null default 'neft' check (mode in ('neft','rtgs','imps')),
  cash_limit     numeric(18,2) check (cash_limit is null or cash_limit > 0),
  status         text not null default 'draft' check (status in ('draft','approved','cancelled')),
  note           text,
  epay_batch_id  uuid references epay_batch(id) on delete set null,
  result         jsonb,                                 -- vouchers made, suppliers that failed, waiting for payment approval
  created_by     uuid references app_user(id) on delete set null,
  approved_by    uuid references app_user(id) on delete set null,
  approved_at    timestamptz,
  created_at     timestamptz not null default now(),
  unique (company_id, number)
);

create table if not exists vms_pay_run_line (
  id             uuid primary key default gen_random_uuid(),
  run_id         uuid not null references vms_pay_run(id) on delete cascade,
  company_id     uuid not null references company(id) on delete cascade,
  ledger_id      uuid not null references ledger(id) on delete cascade,
  bill_name      text not null,
  bill_date      date,
  due_date       date,                                  -- due date used (MSME: at most 45 days from the bill)
  msme           boolean not null default false,
  priority       int not null,                          -- 1 MSME, 2 overdue, 3 due
  amount         numeric(18,2) not null,                -- pending on the bill
  advance        numeric(18,2) not null default 0,      -- adjusted from the supplier's advances
  include        boolean not null default true,
  reason         text,                                  -- why it is left out
  voucher_id     uuid references voucher(id) on delete set null,
  unique (run_id, ledger_id, bill_name)
);
