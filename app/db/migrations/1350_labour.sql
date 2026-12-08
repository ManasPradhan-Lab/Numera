-- LBR-01..10 Labour law compliance (Compliance > Labour Laws, Labour Registers): establishments and registrations,
-- employee labour details, state minimum wages, contractors and contract workers (CLRA under the OSH Code), bonus,
-- maternity cases, accidents, inspections and notices, labour returns filed. Registers, gratuity and checks are worked out
-- from HR, attendance, payroll and exit data already in Numera, so nothing is typed twice. Self-contained (lab_* tables).
-- Every foreign key to another company table is deferrable, so company backup and restore can put rows back in any order.

create table lab_settings (
  company_id   uuid primary key references company(id) on delete cascade,
  data         jsonb not null default '{}'::jsonb,           -- bonus %, overtime cap per quarter, medical bonus, creche allowance ...
  updated_at   timestamptz not null default now()
);

create table lab_establishment (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  name         text not null,
  kind         text not null default 'office' check (kind in ('factory','shop','office','warehouse','site','other')),
  branch_id    uuid references branch(id) on delete set null deferrable initially deferred,
  state_code   char(2) not null references state(code),
  zone         text not null default 'A',                    -- minimum wage zone of the state (A, B, C, metro, rural ...)
  address      text,
  se_reg_no    text, se_valid_to date,                       -- Shops and Establishments registration
  osh_reg_no   text,                                         -- OSH Code registration (Form I on Shram Suvidha)
  factory_licence text, factory_valid_to date,
  lin          text,                                         -- Labour Identification Number
  industrial   boolean not null default false,              -- industrial establishment (IR Code standing orders)
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (company_id, name)
);

create table lab_profile (
  employee_id  uuid primary key references employee(id) on delete cascade deferrable initially deferred,
  company_id   uuid not null references company(id) on delete cascade,
  establishment_id uuid references lab_establishment(id) on delete set null deferrable initially deferred,
  category     text not null default 'employee' check (category in ('worker','employee','supervisor','manager')),
  skill        text not null default 'skilled' check (skill in ('unskilled','semi_skilled','skilled','highly_skilled')),
  relative     text,                                         -- father's or spouse's name
  address      text,
  appointment_on date,                                       -- appointment letter given on
  night_consent boolean not null default false,              -- woman's written consent for night work (with transport)
  children     int not null default 0 check (children between 0 and 20),   -- surviving children (maternity weeks)
  nominee      text,
  updated_at   timestamptz not null default now()
);

create table lab_min_wage (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  state_code   char(2) not null references state(code),
  zone         text not null default 'A',
  skill        text not null check (skill in ('unskilled','semi_skilled','skilled','highly_skilled')),
  from_date    date not null,
  basic        numeric(12,2) not null check (basic >= 0),   -- a month
  vda          numeric(12,2) not null default 0 check (vda >= 0),
  source       text,
  unique (company_id, state_code, zone, skill, from_date)
);

create table lab_contractor (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  name         text not null,
  pan          text check (pan is null or pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  ledger_id    uuid references ledger(id) on delete set null deferrable initially deferred,
  establishment_id uuid references lab_establishment(id) on delete set null deferrable initially deferred,
  work         text not null,                                -- nature of work
  max_workers  int not null default 0 check (max_workers >= 0),
  licence_no   text, licence_valid_to date,
  pf_code      text, esic_code text,
  start_on     date, end_on date,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (company_id, name)
);

create table lab_contract_worker (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  contractor_id uuid not null references lab_contractor(id) on delete cascade,
  name         text not null,
  relative     text,
  gender       text check (gender in ('male','female','other')),
  skill        text not null default 'unskilled' check (skill in ('unskilled','semi_skilled','skilled','highly_skilled')),
  uan          text check (uan is null or uan ~ '^[0-9]{12}$'),
  esic_no      text check (esic_no is null or esic_no ~ '^[0-9]{10,17}$'),
  monthly_wage numeric(12,2) not null default 0 check (monthly_wage >= 0),
  from_date    date not null, to_date date,
  created_at   timestamptz not null default now()
);
create index lab_cw_contractor on lab_contract_worker (contractor_id);

create table lab_contract_month (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  contractor_id uuid not null references lab_contractor(id) on delete cascade,
  month        text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  workers      int not null default 0 check (workers >= 0),
  mandays      numeric(8,1) not null default 0 check (mandays >= 0),
  wages_due    numeric(14,2) not null default 0 check (wages_due >= 0),
  wages_paid   numeric(14,2) not null default 0 check (wages_paid >= 0),
  paid_on      date,
  pf_ref       text, esi_ref text,                           -- challan numbers seen
  principal_paid numeric(14,2) not null default 0 check (principal_paid >= 0),   -- paid by us when the contractor did not
  note         text,
  unique (contractor_id, month)
);

create table lab_bonus (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  fy           text not null check (fy ~ '^\d{4}-\d{2}$'),
  pct          numeric(5,2) not null check (pct between 8.33 and 20),
  status       text not null default 'draft' check (status in ('draft','approved','paid','cancelled')),
  lines        jsonb not null default '[]',                  -- [{employee_id, code, name, days, wages, bonus_wages, amount}]
  total        numeric(14,2) not null default 0,
  paid_on      date,
  created_by   uuid references app_user(id) on delete set null deferrable initially deferred,
  created_at   timestamptz not null default now()
);
create unique index lab_bonus_live on lab_bonus (company_id, fy) where status <> 'cancelled';

create table lab_maternity (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  employee_id  uuid not null references employee(id) on delete cascade deferrable initially deferred,
  kind         text not null default 'delivery' check (kind in ('delivery','adoption','commissioning','miscarriage','tubectomy')),
  notice_on    date,
  expected_on  date,
  event_on     date,                                         -- delivery, adoption, miscarriage or operation date
  from_date    date not null,
  to_date      date not null,
  days_worked  int not null default 0,                       -- in the 12 months before the expected date
  daily_wage   numeric(12,2) not null default 0,
  benefit      numeric(14,2) not null default 0,
  medical_bonus numeric(12,2) not null default 0,
  paid_on      date,
  status       text not null default 'open' check (status in ('open','paid','closed','cancelled')),
  note         text,
  created_at   timestamptz not null default now(),
  check (to_date >= from_date)
);

create table lab_accident (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  establishment_id uuid references lab_establishment(id) on delete set null deferrable initially deferred,
  employee_id  uuid references employee(id) on delete set null deferrable initially deferred,
  person       text not null,                                -- name (employee, contract worker, visitor)
  person_kind  text not null default 'employee' check (person_kind in ('employee','contract','visitor')),
  occurred_at  timestamptz not null,
  kind         text not null default 'injury' check (kind in ('injury','fatal','dangerous_occurrence','occupational_disease')),
  place        text,
  what         text not null,
  days_lost    int not null default 0 check (days_lost >= 0),
  reported_on  date, report_ref text,
  created_at   timestamptz not null default now()
);

create table lab_inspection (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  establishment_id uuid references lab_establishment(id) on delete set null deferrable initially deferred,
  kind         text not null default 'inspection' check (kind in ('inspection','notice','show_cause','claim','prosecution')),
  law          text not null,
  authority    text,
  received_on  date not null,
  reply_due    date,
  replied_on   date,
  penalty      numeric(14,2) not null default 0 check (penalty >= 0),
  status       text not null default 'open' check (status in ('open','replied','closed')),
  what         text not null,
  created_at   timestamptz not null default now()
);

create table lab_filing (
  company_id   uuid not null references company(id) on delete cascade,
  key          text not null,
  done_on      date not null,
  ref          text,
  note         text,
  primary key (company_id, key)
);
