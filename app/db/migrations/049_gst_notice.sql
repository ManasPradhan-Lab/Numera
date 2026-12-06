-- Numera 049: GST notices received from the department, their due dates, replies, hearings and orders (GST-10).
create table if not exists gst_notice (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  gstin        text not null,
  form         text not null,              -- ASMT-10, DRC-01, DRC-01A, DRC-01B, DRC-01C, REG-03, REG-17, GSTR-3A, CMP-05, ADT-01, RFD-08, DRC-07, OTHER
  ref_no       text not null,              -- reference number on the notice
  issued_on    date not null,
  received_on  date,
  section      text,
  period_from  date,
  period_to    date,
  subject      text not null,
  tax          numeric(16,2) not null default 0,
  interest     numeric(16,2) not null default 0,
  penalty      numeric(16,2) not null default 0,
  due_on       date not null,              -- reply (or appeal) due date; extensions move it
  status       text not null default 'open' check (status in ('open','replied','hearing','order','appeal','closed')),
  owner_name   text,                       -- who is handling it: staff or CA
  outcome      text,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (company_id, gstin, form, ref_no)
);
create table if not exists gst_notice_step (
  id          uuid primary key default gen_random_uuid(),
  notice_id   uuid not null references gst_notice(id) on delete cascade,
  kind        text not null check (kind in ('reply','hearing','extension','order','payment','appeal','note')),
  on_date     date not null,
  ref_no      text,
  text        text,
  amount      numeric(16,2),
  next_date   date,                         -- hearing date, extended due date, appeal due date
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists gst_notice_step_notice on gst_notice_step(notice_id, on_date);
