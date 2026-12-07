-- CS-01..02 Company secretarial: directors and KMP, board, committee and general meetings with notice, attendance, quorum,
-- resolutions and minutes; statutory registers (members, charges, related-party contracts, loans and investments); MCA filings due and filed.
create table cs_director (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  name          text not null,
  din           text,                                -- 8 digits; KMP without DIN allowed
  pan           text,
  role          text not null default 'director' check (role in ('director','managing_director','whole_time_director','independent_director','nominee_director','company_secretary','cfo','ceo','manager')),
  email         text,
  appointed_on  date not null,
  ceased_on     date,
  kyc_fy        text,                                -- FY of the last DIR-3 KYC, '2024-25'
  created_at    timestamptz not null default now()
);
create unique index cs_director_din on cs_director (company_id, din) where din is not null and ceased_on is null;

create table cs_meeting (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  number        text not null,                       -- BM/2026-27/1, AGM/2026
  kind          text not null check (kind in ('board','audit_committee','nrc','csr_committee','stakeholders_committee','agm','egm')),
  date          date not null,
  time          text,
  venue         text,
  mode          text not null default 'physical' check (mode in ('physical','video','hybrid')),
  notice_on     date,
  short_notice  boolean not null default false,       -- shorter notice with consent (s.101(1) proviso, s.173(3) proviso)
  members_present int,                               -- general meetings
  agenda        jsonb not null default '[]',          -- [{item, kind: ordinary|special|board|noting, text, result, mgt14, auditor}]
  attendance    jsonb not null default '[]',          -- [{director_id, name, present, mode}]
  chair         text,
  minutes       text,
  minutes_draft_on date,
  minutes_signed_on date,
  status        text not null default 'planned' check (status in ('planned','held','cancelled')),
  cancel_reason text,
  created_at    timestamptz not null default now(),
  unique (company_id, number)
);

create table cs_register (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  kind          text not null check (kind in ('members','charges','contracts','loans')),
  entry_on      date not null,
  party         text not null,
  data          jsonb not null default '{}',          -- members: folio, shares, class, nominal; charges: amount, assets, charge_id; contracts: nature, value, interest; loans: kind, amount, purpose
  ended_on      date,                                -- shares transferred, charge satisfied, contract ended
  note          text,
  created_at    timestamptz not null default now()
);
create index cs_register_kind on cs_register (company_id, kind);

create table cs_filing (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references company(id) on delete cascade,
  key           text not null,                       -- form and what it is for: 'AOC-4|2025-26'
  form          text not null,
  due_on        date,
  filed_on      date not null,
  srn           text,
  fee           numeric(12,2),
  note          text,
  created_at    timestamptz not null default now(),
  unique (company_id, key)
);
