-- IA-01..03 Internal audit: risk and control matrix with control tests (internal financial controls), CARO 2020 checklist by year
-- with evidence from the books, and audit queries raised, answered and closed. Duties (segregation) checks are worked out from the edit log.
create table risk_control (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  code         text not null,
  process      text not null,
  risk         text not null,
  control      text not null,
  control_type text not null default 'preventive' check (control_type in ('preventive','detective')),
  nature       text not null default 'manual' check (nature in ('manual','automated','it_dependent')),
  frequency    text not null default 'monthly' check (frequency in ('each','daily','weekly','monthly','quarterly','yearly')),
  owner        text,
  is_key       boolean not null default true,
  system_check text,                                  -- key of a check Numera can run on the books
  test_steps   text,
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (company_id, code)
);

create table control_test (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  control_id   uuid not null references risk_control(id) on delete cascade,
  period       text not null,                         -- 'FY 2026-27 Q3' or a month
  tested_on    date not null,
  tester       text not null,
  sample_size  int not null default 0 check (sample_size >= 0),
  exceptions   int not null default 0 check (exceptions >= 0),
  result       text not null check (result in ('effective','deficient','significant','material_weakness')),
  note         text,
  action       text,                                  -- remediation agreed
  created_at   timestamptz not null default now()
);

create table caro_item (
  company_id   uuid not null references company(id) on delete cascade,
  fy           text not null,                         -- '2026-27'
  clause       text not null,                         -- '3(i)(a)'
  status       text not null default 'open' check (status in ('open','ok','qualified','na')),
  remark       text,
  reviewed_by  text,
  reviewed_on  date,
  primary key (company_id, fy, clause)
);

create table audit_query (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  number       text not null,
  raised_on    date not null,
  raised_by    text not null,
  area         text not null,
  ref          text,                                  -- voucher, invoice or ledger the query is about
  query        text not null,
  priority     text not null default 'normal' check (priority in ('low','normal','high')),
  assigned_to  text,
  due_on       date,
  status       text not null default 'open' check (status in ('open','answered','closed')),
  answer       text,
  answered_by  text,
  answered_on  date,
  closed_on    date,
  created_at   timestamptz not null default now(),
  unique (company_id, number)
);
