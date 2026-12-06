-- Numera 083: DSK-01 visitor register and gate kiosk. One row per gate entry: a visitor, a vehicle, or goods coming in or
-- going out. Only the last 4 characters of an identity document are kept.
create table if not exists gate_entry (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  pass_no      text not null,
  kind         text not null default 'visitor' check (kind in ('visitor','vehicle','material_in','material_out')),
  name         text not null,
  phone        text,
  from_company text,
  purpose      text,
  host_user_id uuid references app_user(id) on delete set null,
  host_name    text,
  people       integer not null default 1 check (people between 1 and 500),
  id_type      text check (id_type in ('aadhaar','pan','driving','voter','passport','company','other')),
  id_last4     text check (id_last4 is null or id_last4 ~ '^[A-Z0-9]{1,4}$'),
  vehicle_no   text,
  carrying     text,
  doc_ref      text,
  status       text not null default 'in' check (status in ('expected','in','out','cancelled')),
  expected_on  date,
  in_at        timestamptz,
  out_at       timestamptz,
  gate         text,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (company_id, pass_no)
);
create index if not exists gate_entry_day on gate_entry (company_id, in_at);
insert into setting_default (key, value, section, label, help) values
('dsk.overstay_hours','8','Gate','Visitors in for more than (hours)','A visitor still inside after this many hours shows in alerts')
on conflict (key) do nothing;
update setting_default set editable = true where key = 'dsk.overstay_hours';
