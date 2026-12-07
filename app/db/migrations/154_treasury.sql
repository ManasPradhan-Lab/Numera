-- TRY-01..04 Treasury: bank borrowings and limits, drawing power statements, letters of credit and bank guarantees, deposits and investments.

create table borrowing (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  kind          text not null check (kind in ('term_loan','cash_credit','overdraft','wcdl','vehicle_loan','other')),
  lender        text not null,
  account_no    text,
  ledger_id     uuid not null references ledger(id),       -- the loan or CC/OD account in the books
  sanction      numeric(18,2) not null check (sanction > 0),
  sanctioned_on date not null,
  rate          numeric(6,3) not null check (rate >= 0 and rate <= 40),
  rate_type     text not null default 'floating' check (rate_type in ('fixed','floating')),
  start_date    date not null,
  tenure_months int check (tenure_months is null or tenure_months between 1 and 480),
  moratorium_months int not null default 0 check (moratorium_months between 0 and 60),
  repayment     text not null default 'emi' check (repayment in ('emi','equal_principal','bullet','on_demand')),
  margin_stock  numeric(5,2) not null default 25 check (margin_stock between 0 and 100),
  margin_debtors numeric(5,2) not null default 40 check (margin_debtors between 0 and 100),
  debtor_days   int not null default 90 check (debtor_days between 1 and 365),
  renewal_due   date,
  security      text,
  covenants     jsonb not null default '[]',               -- [{metric, kind: 'min'|'max', value}]
  interest_runs jsonb not null default '{}',               -- month (YYYY-MM) -> voucher id of the interest booked
  status        text not null default 'active' check (status in ('active','closed')),
  notes         text,
  created_at    timestamptz not null default now()
);
create index on borrowing (company_id);
create unique index borrowing_ledger on borrowing (ledger_id) where status = 'active';

create table dp_statement (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  borrowing_id  uuid not null references borrowing(id) on delete cascade,
  as_on         date not null,
  figures       jsonb not null,                            -- stock, creditors, debtors by age, margins, dp, limit, outstanding
  drawing_power numeric(18,2) not null,
  status        text not null default 'draft' check (status in ('draft','submitted')),
  submitted_on  date,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (borrowing_id, as_on)
);

create table lc_bg (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  kind          text not null check (kind in ('lc','bg')),
  bank_ledger_id uuid not null references ledger(id),
  number        text not null,
  party_ledger_id uuid references ledger(id),
  beneficiary   text not null,
  purpose       text,
  amount        numeric(18,2) not null check (amount > 0),
  currency      text not null default 'INR',
  issued_on     date not null,
  expiry        date not null,
  claim_until   date,
  margin_pct    numeric(5,2) not null default 0 check (margin_pct between 0 and 100),
  commission    numeric(18,2) not null default 0,
  margin_voucher_id uuid references voucher(id) on delete set null,
  release_voucher_id uuid references voucher(id) on delete set null,
  status        text not null default 'open' check (status in ('open','utilised','invoked','expired','closed')),
  closed_on     date,
  created_at    timestamptz not null default now(),
  check (expiry >= issued_on)
);
create index on lc_bg (company_id, expiry);
create unique index lc_bg_no on lc_bg (company_id, kind, number);

create table investment (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  kind          text not null check (kind in ('fd','mutual_fund','bond','shares','other')),
  name          text not null,
  ref_no        text,
  ledger_id     uuid not null references ledger(id),
  amount        numeric(18,2) not null check (amount > 0),
  start_date    date not null,
  maturity_date date,
  rate          numeric(6,3),
  compounding   text not null default 'quarterly' check (compounding in ('simple','monthly','quarterly','half_yearly','yearly')),
  payout        text not null default 'cumulative' check (payout in ('cumulative','monthly','quarterly','yearly')),
  units         numeric(18,4),
  nav           numeric(18,4),
  nav_on        date,
  lien          text,
  accrued_to    date,
  status        text not null default 'open' check (status in ('open','matured','closed')),
  closed_on     date,
  close_voucher_id uuid references voucher(id) on delete set null,
  created_at    timestamptz not null default now(),
  check (maturity_date is null or maturity_date >= start_date)
);
create index on investment (company_id, maturity_date);
create unique index investment_ledger on investment (ledger_id) where status = 'open';

create table investment_accrual (
  id            uuid primary key default gen_random_uuid(),
  investment_id uuid not null references investment(id) on delete cascade,
  from_date     date not null,
  to_date       date not null,
  amount        numeric(18,2) not null,
  voucher_id    uuid references voucher(id) on delete set null,
  created_at    timestamptz not null default now()
);

-- HR-09: settlement vouchers may go with the company (same rule as other tables).
alter table exit_settlement drop constraint exit_settlement_voucher_id_fkey,
  add constraint exit_settlement_voucher_id_fkey foreign key (voucher_id) references voucher(id) on delete set null;
alter table exit_settlement drop constraint exit_settlement_pay_voucher_id_fkey,
  add constraint exit_settlement_pay_voucher_id_fkey foreign key (pay_voucher_id) references voucher(id) on delete set null;
