-- LNS-01..07 Loans and subsidies: government incentives and subsidy claims (capital subsidy, interest subvention, SGST
-- reimbursement, power and stamp duty refunds, PMEGP margin money, PLI, export interest equalisation) from eligibility to money
-- received, with their accounting, conditions and lock-ins; credit guarantees on Treasury loans (CGTMSE, CGFMU, CGSSI) and their
-- annual fees; loan applications to banks and NBFCs under Mudra, Stand-Up India, PMEGP and others. Range 1550-1599.
-- Loans themselves stay in Treasury (borrowing, 154); this module links to them.

create table lns_claim (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  number          text not null,                               -- SC/0001
  kind            text not null check (kind in ('capital_subsidy','interest_subvention','sgst_reimbursement','power_subsidy','stamp_duty','pmegp_margin','pli','export_ies','training','other')),
  scheme          text not null,                               -- e.g. Maharashtra PSI 2019, PMEGP, PLI Auto Components
  authority       text,                                        -- DIC, KVIC, state industries department, ministry, bank
  ref_no          text,                                        -- application / sanction number
  borrowing_id    uuid references borrowing(id) on delete set null,
  asset_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,                  -- the plant or building the capital subsidy is for (reduce-cost treatment)
  period_from     date,
  period_to       date,
  claimed         numeric(18,2) not null default 0 check (claimed >= 0),
  rate            numeric(6,3) check (rate is null or (rate > 0 and rate <= 20)),   -- interest subvention % a year
  cap             numeric(18,2) check (cap is null or cap > 0),                    -- the scheme's limit for this claim
  status          text not null default 'eligible' check (status in ('eligible','applied','query','sanctioned','received','rejected','lapsed','clawed_back')),
  applied_on      date,
  sanctioned_on   date,
  sanctioned      numeric(18,2) check (sanctioned is null or sanctioned >= 0),
  received        numeric(18,2) not null default 0,
  treatment       text not null default 'income' check (treatment in ('income','deferred','asset_cost','reduce_expense','pmegp')),
  life_years      int check (life_years is null or life_years between 1 and 60),    -- deferred capital grant released over the asset's life
  released        numeric(18,2) not null default 0,
  lock_in_until   date,                                        -- keep producing / keep the asset / keep employment until
  sanction_voucher_id uuid references voucher(id) on delete set null,
  adjust_voucher_id   uuid references voucher(id) on delete set null,   -- PMEGP: margin money adjusted to the loan after the lock-in
  reason          text,
  note            text,
  created_by      uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (company_id, number),
  check (period_to is null or period_from is null or period_to >= period_from)
);
create index on lns_claim (company_id, status);

-- Money received against a claim (one claim can come in parts), and each year's release of a deferred grant.
create table lns_move (
  id              uuid primary key default gen_random_uuid(),
  claim_id        uuid not null references lns_claim(id) on delete cascade,
  kind            text not null check (kind in ('receipt','release','clawback')),
  date            date not null,
  amount          numeric(18,2) not null check (amount > 0),
  bank_ledger_id  uuid references ledger(id) on delete set null deferrable initially deferred,
  voucher_id      uuid references voucher(id) on delete set null,
  note            text,
  created_at      timestamptz not null default now()
);
create index on lns_move (claim_id);

-- Conditions a sanction carries: utilisation or CA certificates, annual returns to the DIC, staying in production, employment.
create table lns_condition (
  id              uuid primary key default gen_random_uuid(),
  claim_id        uuid not null references lns_claim(id) on delete cascade,
  what            text not null,
  due_on          date not null,
  every_months    int check (every_months is null or every_months between 1 and 60),   -- repeats (annual certificate = 12)
  done_on         date,
  note            text,
  created_at      timestamptz not null default now()
);
create index on lns_condition (claim_id, due_on);

-- Credit guarantees on Treasury loans: CGTMSE, CGFMU (Mudra), CGSSI (Stand-Up India), NCGTC and others; annual fee on the outstanding.
create table lns_guarantee (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  borrowing_id    uuid not null references borrowing(id) on delete cascade,
  scheme          text not null check (scheme in ('CGTMSE','CGFMU','CGSSI','CGSSD','ECLGS','NCGTC','other')),
  guarantee_no    text,
  cover_pct       numeric(5,2) not null default 75 check (cover_pct > 0 and cover_pct <= 100),
  covered_amount  numeric(18,2) not null check (covered_amount > 0),
  fee_pct         numeric(6,3) not null check (fee_pct >= 0 and fee_pct <= 5),
  start_on        date not null,
  end_on          date,
  status          text not null default 'active' check (status in ('active','closed','invoked')),
  note            text,
  created_at      timestamptz not null default now(),
  unique (borrowing_id, scheme)
);
create table lns_guarantee_fee (
  id              uuid primary key default gen_random_uuid(),
  guarantee_id    uuid not null references lns_guarantee(id) on delete cascade,
  year_from       date not null,
  base            numeric(18,2) not null,
  fee             numeric(18,2) not null,
  gst             numeric(18,2) not null default 0,
  paid_on         date not null,
  voucher_id      uuid references voucher(id) on delete set null,
  unique (guarantee_id, year_from)
);

-- Loan applications to banks and NBFCs until they are sanctioned and booked in Treasury.
create table lns_application (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  number          text not null,                               -- LA/0001
  lender          text not null,
  product         text not null check (product in ('term_loan','cash_credit','overdraft','wcdl','vehicle_loan','other')),
  scheme          text check (scheme in ('mudra','standup','pmegp','cgtmse','pmsvanidhi','state','none')),
  amount          numeric(18,2) not null check (amount > 0),
  purpose         text,
  status          text not null default 'preparing' check (status in ('preparing','submitted','query','sanctioned','rejected','withdrawn','booked')),
  submitted_on    date,
  decided_on      date,
  sanctioned      numeric(18,2),
  rate            numeric(6,3),
  tenure_months   int,
  docs            jsonb not null default '[]',                 -- [{doc, done}]
  borrowing_id    uuid references borrowing(id) on delete set null,
  reason          text,
  note            text,
  created_by      uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (company_id, number)
);
