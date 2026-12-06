-- Numera 055: saved report views (PLT-16): a named period (fixed dates or "last month" style) and filters per report screen,
-- kept for the user or shared with everyone in the company.
create table if not exists report_view (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  user_id     uuid not null references app_user(id) on delete cascade,
  screen      text not null,
  name        text not null,
  params      jsonb not null,
  shared      boolean not null default false,
  created_at  timestamptz not null default now()
);
create unique index if not exists report_view_name on report_view(company_id, user_id, screen, lower(name));
