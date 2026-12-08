-- LIC-01..08 Licences and renewals (module "licences", Compliance menu, migrations 1300-1349).
-- Every licence, consent, registration and certificate a business must hold (factory licence, pollution consent CTE/CTO,
-- FSSAI, fire NOC, trade licence, shops and establishment, IEC, BIS, drug licences, legal metrology, CLRA, boiler, PESO ...),
-- with its validity history, files, renewal workflow, fees posted to the books, conditions and periodic returns, and
-- inspections or notices from the authority. Self-contained (lic_* tables): the ready list of Indian licence types lives in
-- code (shared/licences.ts); a company adds its own types in lic_type. Foreign keys to other company tables are deferrable,
-- so company backup and restore can put rows back in any order.

create table lic_type (                          -- a company's own licence types (the ready ones are in code)
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  code          text not null check (code ~ '^X-[A-Z0-9_]{2,20}$'),
  name          text not null,
  category      text not null default 'other',
  authority     text,
  law           text,
  validity_months int check (validity_months is null or validity_months between 1 and 360),
  lead_days     int not null default 60 check (lead_days between 0 and 365),
  docs          text[] not null default '{}',
  returns       jsonb not null default '[]'::jsonb,
  created_at    timestamptz not null default now(),
  unique (company_id, code)
);

create table lic_setting (
  company_id    uuid primary key references company(id) on delete cascade,
  auto_remind   boolean not null default true,                   -- daily e-mail reminders to owners (company mail server)
  steps         int[] not null default '{60,30,15,7,0}',         -- days before expiry when owners are reminded (plus the type's lead days)
  escalate_to   uuid references app_user(id) on delete set null deferrable initially deferred,  -- after expiry, also to this person
  fee_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,      -- default: Licence and Registration Fees
  updated_at    timestamptz not null default now()
);

create table lic_licence (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  type_code     text not null,                                   -- ready type code (FACTORY, CTO ...) or a company type X-...
  title         text not null,                                   -- "Factory licence - Bhiwandi plant"
  number        text,
  authority     text,
  site          text,
  branch_id     uuid references branch(id) on delete set null deferrable initially deferred,
  issued_on     date,
  valid_from    date,
  valid_to      date,                                            -- null = no expiry (IEC, Udyam, S&E in many states)
  lead_days     int not null default 60 check (lead_days between 0 and 365),
  owner_id      uuid references app_user(id) on delete set null deferrable initially deferred,
  backup_id     uuid references app_user(id) on delete set null deferrable initially deferred,
  capacity      text,                                            -- licensed limits: workers, HP, products, tonnes a year ...
  conditions    text,
  portal        text,                                            -- where it is applied for (Nivesh Mitra, FoSCoS, OCMMS ...)
  status        text not null default 'active' check (status in ('active','applied','surrendered','cancelled')),  -- applied = first application pending
  closed_on     date,
  note          text,
  created_by    uuid references app_user(id) on delete set null deferrable initially deferred,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
create index lic_licence_due on lic_licence (company_id, valid_to);

create table lic_renewal (                       -- one renewal, amendment or first application, with its steps
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  licence_id    uuid not null references lic_licence(id) on delete cascade,
  number        text not null,                                   -- LR/0001
  kind          text not null default 'renewal' check (kind in ('renewal','amendment','new')),
  status        text not null default 'open' check (status in ('open','applied','approved','rejected','cancelled')),
  docs_done     text[] not null default '{}',                    -- documents ticked off the type's checklist
  applied_on    date,
  app_ref       text,                                            -- application / acknowledgement number
  inspection_on date,
  approved_on   date,
  new_number    text,
  new_from      date,
  new_to        date,
  fee           numeric(14,2) not null default 0 check (fee >= 0),
  late_fee      numeric(14,2) not null default 0 check (late_fee >= 0),
  paid_on       date,
  paid_from_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,
  prepaid       boolean not null default false,                  -- spread the fee over the validity (Prepaid Licence Fees)
  amortised     numeric(14,2) not null default 0 check (amortised >= 0),
  voucher_id    uuid references voucher(id) on delete set null deferrable initially deferred,
  note          text,
  created_by    uuid references app_user(id) on delete set null deferrable initially deferred,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);
create unique index lic_renewal_one_open on lic_renewal (licence_id) where status in ('open','applied');

create table lic_period (                        -- validity history: one row per licence period that ended
  id            uuid primary key default gen_random_uuid(),
  licence_id    uuid not null references lic_licence(id) on delete cascade,
  number        text,
  valid_from    date,
  valid_to      date,
  renewal_id    uuid references lic_renewal(id) on delete set null,
  closed_at     timestamptz not null default now()
);

create table lic_file (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  licence_id    uuid not null references lic_licence(id) on delete cascade,
  renewal_id    uuid references lic_renewal(id) on delete set null,
  inspection_id uuid,
  kind          text not null default 'licence' check (kind in ('licence','application','challan','certificate','inspection','report','other')),
  name          text not null,
  mime          text not null,
  data          bytea not null,
  size          int not null,
  uploaded_by   uuid references app_user(id) on delete set null deferrable initially deferred,
  uploaded_at   timestamptz not null default now()
);
create index lic_file_licence on lic_file (licence_id);

create table lic_obligation (                    -- a condition of the licence or a periodic return under it
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  licence_id    uuid not null references lic_licence(id) on delete cascade,
  kind          text not null default 'return' check (kind in ('return','condition')),
  title         text not null,
  form          text,
  freq          text not null check (freq in ('once','monthly','quarterly','half_yearly','annual')),
  due_rule      text not null,                                   -- once: YYYY-MM-DD; monthly/quarterly: day; half_yearly/annual: MM-DD[,MM-DD]
  active        boolean not null default true,
  note          text,
  created_at    timestamptz not null default now()
);

create table lic_obligation_done (
  obligation_id uuid not null references lic_obligation(id) on delete cascade,
  due           date not null,
  done_on       date not null,
  ref           text,
  done_by       uuid references app_user(id) on delete set null deferrable initially deferred,
  primary key (obligation_id, due)
);

create table lic_inspection (                    -- inspections, notices, directions and show-cause notices
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  licence_id    uuid references lic_licence(id) on delete set null,
  number        text not null,                                   -- LN/0001
  kind          text not null default 'inspection' check (kind in ('inspection','notice','direction','show_cause','closure')),
  authority     text,
  ref_no        text,
  date          date not null,
  subject       text not null,
  reply_due     date,
  status        text not null default 'open' check (status in ('open','replied','closed')),
  action        text,
  replied_on    date,
  penalty       numeric(14,2) not null default 0 check (penalty >= 0),
  paid_from_ledger_id uuid references ledger(id) on delete set null deferrable initially deferred,
  voucher_id    uuid references voucher(id) on delete set null deferrable initially deferred,
  created_by    uuid references app_user(id) on delete set null deferrable initially deferred,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);

create table lic_reminder (                      -- reminders sent or logged (one per licence, step and expiry date)
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  licence_id    uuid not null references lic_licence(id) on delete cascade,
  valid_to      date not null,
  step          int not null,                                    -- days before expiry; negative = escalation after expiry
  channel       text not null check (channel in ('email','logged')),
  sent_to       text,
  error         text,
  at            timestamptz not null default now(),
  unique (licence_id, valid_to, step)
);
alter table lic_file add constraint lic_file_inspection_fk foreign key (inspection_id) references lic_inspection(id) on delete set null;
