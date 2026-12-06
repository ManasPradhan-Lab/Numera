-- PLT-07 Report builder: saved custom reports (source, columns, filters, grouping, sort), private or shared with the company's users.
create table saved_report (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  name        text not null,
  source      text not null,
  spec        jsonb not null,               -- {columns, filters, group_by, sort, desc}
  shared      boolean not null default false,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, name)
);
