-- SUB-05..08 Subscriptions: usage and meter billing, renewals, mandates and dunning, revenue recognition.

-- SUB-05 metered plans: units used in a period, less the units included, at the plan's price per unit (or its bands);
-- never less than the minimum charge. Billed after the period (with the next bill when billing in advance).
alter table sub_plan drop constraint if exists sub_plan_pricing_check;
alter table sub_plan add constraint sub_plan_pricing_check check (pricing in ('flat','per_unit','tiered','volume','metered'));
alter table sub_plan add column if not exists included_units numeric(18,3) not null default 0 check (included_units >= 0);
alter table sub_plan add column if not exists min_charge numeric(18,2) not null default 0 check (min_charge >= 0);
alter table sub_plan add column if not exists meter boolean not null default false;   -- readings (copier counter, kWh) instead of units used

create table if not exists sub_usage (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  subscription_id uuid not null references sub_subscription(id) on delete cascade,
  plan_id         uuid not null references sub_plan(id) on delete cascade,
  on_date         date not null,
  qty             numeric(18,3) not null check (qty >= 0),       -- units used (for a meter: this reading less the last one)
  reading         numeric(18,3),                                 -- meter reading, when the plan is read from a meter
  source          text not null default 'manual' check (source in ('manual','import','api','portal')),
  note            text,
  created_by      uuid references app_user(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists sub_usage_sub on sub_usage (subscription_id, plan_id, on_date);

alter table sub_bill_line drop constraint if exists sub_bill_line_what_check;
alter table sub_bill_line add constraint sub_bill_line_what_check check (what in ('recurring','setup','proration','credit','usage'));
alter table sub_bill_line add column if not exists units numeric(18,3);    -- usage: units used in the period

-- SUB-06 renewals and SUB-07 dunning: every reminder sent or logged.
create table if not exists sub_reminder (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references company(id) on delete cascade,
  subscription_id uuid not null references sub_subscription(id) on delete cascade,
  kind            text not null check (kind in ('renewal','dunning')),
  step            int not null default 0,                         -- dunning step (1, 2...) or days before term end
  voucher_id      uuid references voucher(id) on delete cascade,  -- dunning: the overdue invoice
  channel         text not null check (channel in ('email','whatsapp','logged')),
  sent_to         text,
  subject         text,
  body            text,
  error           text,
  user_id         uuid references app_user(id) on delete set null,
  at              timestamptz not null default now()
);
create index if not exists sub_reminder_sub on sub_reminder (subscription_id, kind, at);
create unique index if not exists sub_reminder_dunning_once on sub_reminder (voucher_id, subscription_id, step) where kind = 'dunning' and error is null;

alter table sub_subscription add column if not exists renewal_quote_id uuid references trade_doc(id) on delete set null;
alter table sub_subscription add column if not exists renewal_note text;           -- what the customer said (worklist)
alter table sub_subscription add column if not exists mandate_id uuid;

-- SUB-07 payment mandates (UPI Autopay, e-NACH, card, post-dated cheques): a register only; money is collected by the
-- company's bank or payment gateway and recorded here as receipts.
create table if not exists sub_mandate (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  customer_id   uuid not null references ledger(id) deferrable initially deferred,
  kind          text not null check (kind in ('upi_autopay','enach','card','pdc','standing_instruction')),
  reference     text not null,                                   -- UMRN, UPI mandate id, card token, cheque numbers
  bank          text,
  max_amount    numeric(18,2) check (max_amount is null or max_amount > 0),
  start_date    date not null,
  end_date      date,
  status        text not null default 'active' check (status in ('pending','active','paused','revoked')),
  note          text,
  created_by    uuid references app_user(id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (company_id, kind, reference)
);
alter table sub_subscription add constraint sub_subscription_mandate_fk foreign key (mandate_id) references sub_mandate(id) on delete set null;

alter table sub_setting add column if not exists dunning jsonb not null default '[{"days":3,"action":"remind"},{"days":10,"action":"remind"},{"days":21,"action":"pause"}]';
alter table sub_setting add column if not exists auto_remind boolean not null default false;     -- send renewal and dunning reminders on their own
alter table sub_setting add column if not exists renewal_days int[] not null default '{60,30,7}';
alter table sub_setting add column if not exists bank_ledger_id uuid references ledger(id) on delete set null;   -- mandate collections land here

-- SUB-08 revenue recognition: billed revenue for days after a month end is moved to "Income Received in Advance" by a
-- journal at each month end (true-up of the balance), so income is spread over the service period (Ind AS 115).
alter table sub_setting add column if not exists revrec boolean not null default false;
alter table sub_setting add column if not exists deferred_ledger_id uuid references ledger(id) on delete set null;
create table if not exists sub_revrec (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  month_end   date not null,
  deferred    jsonb not null,        -- {income ledger id: deferred amount at the month end}
  total       numeric(18,2) not null,
  voucher_id  uuid references voucher(id) on delete set null,
  user_id     uuid references app_user(id) on delete set null,
  at          timestamptz not null default now(),
  unique (company_id, month_end)
);
