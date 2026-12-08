-- ESG-01..10 ESG and BRSR reporting: sites, emission factors, activity data (Scope 1 and 2, energy), spend maps for Scope 3,
-- water, waste, safety incidents, governance register, NGRBC policies, value chain partners, typed BRSR and scorecard answers,
-- targets and a year lock. Self-contained (esg_* tables). Workforce, payroll, travel, freight, fleet fuel and the books are read
-- where they exist, so the module can be sold alone, in a bundle or inside the full ERP.
-- Years are Indian financial years written '2026-27'; months 'YYYY-MM'. Every foreign key to another company table is
-- deferrable, so company backup and restore can put rows back in any order.

create table esg_settings (
  company_id   uuid primary key references company(id) on delete cascade,
  data         jsonb not null default '{}'::jsonb,          -- PPP rate, output unit, output and revenue per year, commuting, hours, Section A facts
  updated_at   timestamptz not null default now()
);

create table esg_site (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  name         text not null,
  kind         text not null default 'plant' check (kind in ('plant','office','warehouse','store','other')),
  branch_id    uuid references branch(id) on delete set null deferrable initially deferred,
  state_code   char(2),
  address      text,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (company_id, name)
);

create table esg_factor (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  code         text not null,
  name         text not null,
  category     text not null check (category in ('fuel','mobile','electricity','renewable','refrigerant','process','spend','travel','freight','commute','other')),
  scope        int not null check (scope in (1,2,3)),
  unit         text not null,                                -- litre, kg, kWh, scm, tonne, rupee, passenger_km, tonne_km, km
  kg_per_unit  numeric(14,6) not null check (kg_per_unit >= 0),    -- kg CO2e per unit
  gj_per_unit  numeric(14,6) check (gj_per_unit is null or gj_per_unit >= 0),  -- energy content; null when not energy
  renewable    boolean not null default false,
  source       text,
  year         text,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (company_id, code)
);

create table esg_activity (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  site_id      uuid references esg_site(id) on delete set null deferrable initially deferred,
  period       text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  factor_id    uuid not null references esg_factor(id) on delete restrict deferrable initially deferred,
  quantity     numeric(16,4) not null check (quantity >= 0),
  kg           numeric(18,4) not null default 0,              -- kg CO2e worked out with the factor at save time
  gj           numeric(18,4) not null default 0,
  amount       numeric(16,2),                                 -- rupees spent, when known
  source       text not null default 'manual' check (source in ('manual','import','books','fleet')),
  ref_id       uuid,                                          -- voucher or fleet fuel row it came from (no double pull)
  note         text,
  evidence     bytea,
  evidence_mime text,
  evidence_name text,
  status       text not null default 'draft' check (status in ('draft','approved')),
  approved_by  uuid references app_user(id) on delete set null,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index esg_activity_period on esg_activity (company_id, period);
create unique index esg_activity_ref on esg_activity (company_id, source, ref_id, factor_id) where ref_id is not null;

-- Which items bought are fuel or power (quantity from purchase bills), and which ledgers are Scope 3 spend.
create table esg_item_map (
  company_id   uuid not null references company(id) on delete cascade,
  item_id      uuid not null references item(id) on delete cascade deferrable initially deferred,
  factor_id    uuid not null references esg_factor(id) on delete cascade deferrable initially deferred,
  per_unit     numeric(14,6) not null default 1 check (per_unit > 0),   -- factor units in one item unit (e.g. 1 drum = 200 litre)
  primary key (company_id, item_id)
);
create table esg_spend_map (
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade deferrable initially deferred,
  category     text not null check (category in ('c1','c2','c4','c5','c6','c7','c8','c9','c12','excluded')),  -- GHG Protocol Scope 3 categories
  factor_id    uuid references esg_factor(id) on delete set null deferrable initially deferred,
  primary key (company_id, ledger_id)
);

create table esg_water (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  site_id      uuid references esg_site(id) on delete set null deferrable initially deferred,
  period       text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  kind         text not null check (kind in ('withdrawal','discharge','recycled')),
  source       text not null check (source in ('surface','ground','third_party','seawater','rain','other')),  -- for discharge: where it went
  treatment    text not null default 'none' check (treatment in ('none','primary','secondary','tertiary')),
  kl           numeric(16,3) not null check (kl >= 0),          -- kilolitres
  stressed     boolean not null default false,                  -- area with water stress (BRSR leadership)
  note         text,
  status       text not null default 'draft' check (status in ('draft','approved')),
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index esg_water_period on esg_water (company_id, period);

create table esg_waste (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  site_id      uuid references esg_site(id) on delete set null deferrable initially deferred,
  period       text not null check (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  category     text not null check (category in ('plastic','e_waste','bio_medical','c_and_d','battery','radioactive','hazardous','non_hazardous')),
  route        text not null check (route in ('recycled','reused','recovered','incinerated','landfilled','disposed','stored')),
  tonnes       numeric(14,4) not null check (tonnes >= 0),
  handler      text,                                            -- authorised recycler / TSDF / PCB-registered vendor
  note         text,
  status       text not null default 'draft' check (status in ('draft','approved')),
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index esg_waste_period on esg_waste (company_id, period);

create table esg_safety (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  site_id      uuid references esg_site(id) on delete set null deferrable initially deferred,
  number       text not null,
  date         date not null,
  person       text not null default 'employee' check (person in ('employee','worker','contractor','visitor')),
  kind         text not null check (kind in ('lti','recordable','high_consequence','fatality','near_miss','first_aid')),
  days_lost    numeric(8,1) not null default 0 check (days_lost >= 0),
  employee_id  uuid references employee(id) on delete set null deferrable initially deferred,
  what         text not null,
  action       text,
  status       text not null default 'open' check (status in ('open','closed')),
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (company_id, number)
);

create table esg_gov (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  kind         text not null check (kind in ('complaint','fine','corruption','conflict','cyber','data_breach','green_credit','product_recall')),
  stakeholder  text check (stakeholder in ('communities','investors','shareholders','employees','workers','customers','value_chain','regulator','other')),
  date         date not null,
  title        text not null,
  amount       numeric(16,2),                                   -- fine, penalty or settlement; green credits count
  authority    text,                                            -- regulator, court, CERT-In ...
  status       text not null default 'pending' check (status in ('pending','resolved','appealed')),
  resolved_on  date,
  note         text,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now()
);

create table esg_policy (
  company_id   uuid not null references company(id) on delete cascade,
  principle    int not null check (principle between 1 and 9),
  has_policy   boolean not null default false,
  board_ok     boolean not null default false,
  web_link     text,
  value_chain  boolean not null default false,                  -- extends to value chain partners
  standard     text,                                            -- ISO 14001, SA 8000 ...
  owner        text,
  note         text,
  primary key (company_id, principle)
);

create table esg_partner (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) on delete cascade deferrable initially deferred,
  fy           text not null check (fy ~ '^\d{4}-\d{2}$'),
  side         text not null check (side in ('supplier','customer')),
  answers      jsonb not null default '{}'::jsonb,
  score        int check (score is null or score between 0 and 100),
  assessed_on  date,
  note         text,
  unique (company_id, ledger_id, fy)
);

-- Typed answers: BRSR questions that the data cannot answer ('brsr.<id>') and MSME scorecard questions ('msme.<id>').
create table esg_answer (
  company_id   uuid not null references company(id) on delete cascade,
  fy           text not null check (fy ~ '^\d{4}-\d{2}$'),
  qid          text not null,
  value        text not null default '',
  updated_by   uuid references app_user(id) on delete set null,
  updated_at   timestamptz not null default now(),
  primary key (company_id, fy, qid)
);

create table esg_target (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  metric       text not null check (metric in ('scope1','scope2','scope12','scope3','energy','renewable_pct','water','waste','waste_recovered_pct','women_pct','ltifr','training_hours')),
  base_fy      text not null check (base_fy ~ '^\d{4}-\d{2}$'),
  target_fy    text not null check (target_fy ~ '^\d{4}-\d{2}$'),
  target_value numeric(16,4) not null,                          -- % cut for 'less' metrics, level to reach for 'more' metrics
  note         text,
  created_at   timestamptz not null default now(),
  unique (company_id, metric, target_fy)
);

-- A year approved for reporting: entries in its months can no longer be changed.
create table esg_lock (
  company_id   uuid not null references company(id) on delete cascade,
  fy           text not null check (fy ~ '^\d{4}-\d{2}$'),
  locked_by    uuid references app_user(id) on delete set null,
  locked_at    timestamptz not null default now(),
  primary key (company_id, fy)
);
