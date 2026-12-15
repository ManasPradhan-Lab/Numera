-- BFU-01..08 Bank feeds and UPI (module "bankfeeds", Accounting › Bank Feeds and UPI, migrations 1450-1499).
-- A feed connection per bank account (statement files from 20+ Indian bank formats, MT940, CAMT.053, Account Aggregator
-- FI data, or a push from a bank or AA provider with an API key), every import kept as a sync with its balance check, the
-- mode / UTR / UPI ID / name read from each line's narration, bank rules that post lines, the company's own and its
-- parties' UPI IDs, UPI collections matched to open invoices, and payment-gateway (PSP) settlements with MDR and GST.
-- Statement lines themselves stay in bank_statement_line (011), so Bank Reconciliation BR01 and Import Statement BS01
-- work on fed lines as before; bfu_line only adds what the feed knows about a line. Foreign keys to other company tables
-- are deferrable, so company backup and restore can put rows back in any order.

create table bfu_connection (                    -- one feed per bank ledger
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  ledger_id     uuid not null references ledger(id) on delete cascade deferrable initially deferred,
  method        text not null default 'file' check (method in ('file','aa','api','email')),
  bank_code     text,                                            -- SBI, HDFC, ICICI ... (format used for files)
  account_mask  text,                                            -- XXXX1234
  aa_handle     text,                                            -- customer id at the Account Aggregator, e.g. 98xxxxxx@onemoney
  status        text not null default 'active' check (status in ('active','paused')),
  low_balance   numeric(18,2),                                   -- alert when the bank balance goes below
  large_debit   numeric(18,2),                                   -- alert on any single debit at or above
  last_sync_at  timestamptz,
  last_balance  numeric(18,2),
  last_balance_on date,
  created_by    uuid references app_user(id) on delete set null deferrable initially deferred,
  created_at    timestamptz not null default now(),
  unique (company_id, ledger_id)
);

create table bfu_consent (                       -- Account Aggregator consent (RBI NBFC-AA framework, ReBIT specs)
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  connection_id uuid not null references bfu_connection(id) on delete cascade,
  aa_name       text not null,                                   -- OneMoney, Finvu, CAMS Finserv, Anumati, NADL, Saafe ...
  handle        text,                                            -- consent handle / id from the AA
  purpose       text not null default '103',                     -- ReBIT purpose code: 103 = aggregated statement (accounting)
  fi_from       date not null,
  fi_to         date,                                            -- null = ongoing (periodic fetch)
  frequency     text not null default 'daily' check (frequency in ('once','hourly','daily','weekly','monthly')),
  expires_on    date not null,
  status        text not null default 'pending' check (status in ('pending','active','paused','revoked','expired','rejected')),
  note          text,
  created_by    uuid references app_user(id) on delete set null deferrable initially deferred,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (fi_to is null or fi_to >= fi_from)
);

create table bfu_sync (                          -- one import: file, AA fetch or push
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  connection_id uuid not null references bfu_connection(id) on delete cascade,
  source        text not null check (source in ('csv','mt940','camt','aa','api')),
  format        text,                                            -- bank format found (HDFC, SBI ...) or the standard
  file_name     text,
  lines         int not null default 0,
  added         int not null default 0,
  duplicates    int not null default 0,
  from_date     date,
  to_date       date,
  opening       numeric(18,2),
  closing       numeric(18,2),
  balance_ok    boolean,                                         -- running balance carried line to line without a gap
  breaks        jsonb not null default '[]'::jsonb,              -- [{date, expected, found}] where lines look missing
  auto_posted   int not null default 0,
  auto_matched  int not null default 0,
  created_by    uuid references app_user(id) on delete set null deferrable initially deferred,
  created_at    timestamptz not null default now()
);
create index bfu_sync_conn on bfu_sync (connection_id, created_at desc);

create table bfu_rule (                          -- bank rule: when a line looks like this, post it to that ledger
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  name          text not null,
  priority      int not null default 100,                        -- lower runs first
  bank_ledger_id uuid references ledger(id) on delete cascade deferrable initially deferred,   -- null = every bank
  side          text not null default 'any' check (side in ('in','out','any')),
  op            text not null default 'contains' check (op in ('contains','starts','equals','regex','vpa')),
  value         text not null,
  mode          text,                                            -- UPI, NEFT, IMPS, RTGS, ACH, CHARGES ... or null = any
  amount_min    numeric(18,2),
  amount_max    numeric(18,2),
  target_ledger_id uuid not null references ledger(id) on delete cascade deferrable initially deferred,
  narration     text,                                            -- {name} {vpa} {utr} {mode} {desc} are filled in
  auto_post     boolean not null default false,                  -- post on import without asking
  active        boolean not null default true,
  hits          int not null default 0,
  last_hit      date,
  created_at    timestamptz not null default now(),
  check (amount_min is null or amount_max is null or amount_max >= amount_min)
);

create table bfu_line (                          -- what the feed read from a statement line
  statement_line_id uuid primary key references bank_statement_line(id) on delete cascade,
  company_id    uuid not null references company(id) on delete cascade,
  sync_id       uuid references bfu_sync(id) on delete set null,
  mode          text,
  utr           text,
  vpa           text,
  party_name    text,
  txn_id        text,                                            -- AA / bank transaction id
  rule_id       uuid references bfu_rule(id) on delete set null,
  how           text check (how in ('rule','upi','settlement','matched','manual'))   -- how the line got into the books
);
create index bfu_line_utr on bfu_line (company_id, utr);

create table bfu_vpa (                           -- UPI IDs: the company's own (collect into a bank) and its parties'
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  vpa           text not null check (vpa ~ '^[a-z0-9._-]{2,200}@[a-z][a-z0-9.-]{1,63}$'),
  own           boolean not null default false,
  bank_ledger_id uuid references ledger(id) on delete cascade deferrable initially deferred,    -- own: the account it settles into
  party_ledger_id uuid references ledger(id) on delete cascade deferrable initially deferred,   -- party: the customer or supplier
  label         text,
  source        text not null default 'manual' check (source in ('manual','learned')),
  created_at    timestamptz not null default now(),
  unique (company_id, vpa),
  check (own = (party_ledger_id is null))
);

create table bfu_setting (
  company_id    uuid primary key references company(id) on delete cascade,
  auto_match    boolean not null default true,                   -- match fed lines to book entries on import
  auto_upi      boolean not null default true,                   -- UPI credits that fit exactly one open invoice become receipts on import
  learn_vpa     boolean not null default true,                   -- remember a payer's UPI ID once a line is posted to a party
  clearing_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,   -- default: Payment Gateway Clearing
  fee_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,        -- default: Payment Gateway Charges
  updated_at    timestamptz not null default now()
);

create table bfu_settlement (                    -- a payout from a payment gateway / UPI PSP into the bank
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  provider      text not null,                                   -- Razorpay, PhonePe, Paytm, Cashfree, PayU, Pine Labs ...
  settlement_id text not null,
  settled_on    date not null,
  bank_ledger_id uuid not null references ledger(id) on delete cascade deferrable initially deferred,
  utr           text,
  gross         numeric(18,2) not null default 0,
  fee           numeric(18,2) not null default 0,
  tax           numeric(18,2) not null default 0,
  refunds       numeric(18,2) not null default 0,
  net           numeric(18,2) not null default 0,
  voucher_id    uuid references voucher(id) on delete set null deferrable initially deferred,
  statement_line_id uuid references bank_statement_line(id) on delete set null,
  status        text not null default 'open' check (status in ('open','posted')),
  created_by    uuid references app_user(id) on delete set null deferrable initially deferred,
  created_at    timestamptz not null default now(),
  unique (company_id, provider, settlement_id)
);

create table bfu_settlement_line (
  id            uuid primary key default gen_random_uuid(),
  settlement_id uuid not null references bfu_settlement(id) on delete cascade,
  payment_id    text not null,
  kind          text not null default 'payment' check (kind in ('payment','refund','adjustment')),
  method        text,                                            -- upi, card, netbanking, wallet
  paid_on       date,
  customer      text,
  invoice_ref   text,                                            -- invoice number from notes / order id
  gross         numeric(18,2) not null default 0,
  fee           numeric(18,2) not null default 0,
  tax           numeric(18,2) not null default 0,
  net           numeric(18,2) not null default 0
);
create index bfu_settlement_line_s on bfu_settlement_line (settlement_id);
