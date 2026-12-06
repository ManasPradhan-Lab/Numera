-- Numera 048: e-way bills for invoices and delivery challans. mode 'practice' is made by Numera without the e-way bill portal.
create table if not exists ewaybill (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  voucher_id     uuid references voucher(id) on delete cascade,
  trade_doc_id   uuid references trade_doc(id) on delete cascade,
  mode           text not null check (mode in ('practice','live')),
  ewb_no         text not null,
  generated_at   timestamptz not null default now(),
  valid_until    timestamptz,                         -- null while Part B (vehicle) is not given
  distance_km    int not null check (distance_km between 1 and 4000),
  odc            boolean not null default false,      -- over-dimensional cargo: 20 km a day
  trans_mode     text not null default '1' check (trans_mode in ('1','2','3','4')),
  vehicle_no     text,
  transporter_id text,
  transporter_name text,
  trans_doc_no   text,
  trans_doc_dt   date,
  payload        jsonb not null,
  history        jsonb not null default '[]'::jsonb,  -- Part B updates and extensions
  status         text not null default 'active' check (status in ('active','cancelled')),
  cancel_reason  text,
  cancel_remark  text,
  cancelled_at   timestamptz,
  created_by     uuid references app_user(id) on delete set null,
  check ((voucher_id is null) <> (trade_doc_id is null))
);
create unique index if not exists ewaybill_active_v on ewaybill (voucher_id) where status = 'active' and voucher_id is not null;
create unique index if not exists ewaybill_active_d on ewaybill (trade_doc_id) where status = 'active' and trade_doc_id is not null;
insert into setting_default (key, value, section, label, help) values
('gst.eway_limit','50000','GST','e-way bill from value ₹','Consignment value (with tax) above which an e-way bill is needed: ₹50,000 inter-state; some states set a higher limit within the state')
on conflict (key) do nothing;
update setting_default set editable = true where key = 'gst.eway_limit';
