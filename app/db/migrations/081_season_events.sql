-- Numera 081: AI-17 festival-aware reorder. A calendar of festivals, wedding seasons and weather seasons per company
-- (filled with Indian defaults on first use, editable), and a supplier lead time per item.
create table if not exists season_event (
  id         uuid primary key default gen_random_uuid(),
  company_id uuid not null references company(id) on delete cascade,
  key        text not null,                       -- same key every year (diwali, holi...): last year's sales teach this year's lift
  name       text not null,
  kind       text not null default 'festival' check (kind in ('festival','wedding','season','local')),
  starts_on  date not null,
  ends_on    date not null,
  lead_days  integer not null default 14 check (lead_days between 0 and 90),   -- buying starts this many days before
  uplift     numeric(6,2) check (uplift is null or uplift between 0.1 and 10),  -- used when history cannot teach it
  is_active  boolean not null default true,
  check (ends_on >= starts_on),
  unique (company_id, key, starts_on)
);
create index if not exists season_event_company on season_event (company_id, starts_on);
alter table item add column if not exists lead_days integer check (lead_days is null or lead_days between 0 and 365);
