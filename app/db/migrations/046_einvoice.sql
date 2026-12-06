-- Numera 046: e-invoices (IRN) for invoices and credit notes. mode 'practice' is made by Numera without the IRP;
-- 'live' rows will come from the IRP through a GST Suvidha Provider. A cancelled IRN stays on record.
create table if not exists einvoice (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  voucher_id     uuid not null references voucher(id) on delete cascade,
  mode           text not null check (mode in ('practice','live')),
  irn            text not null,
  ack_no         text not null,
  ack_dt         timestamptz not null default now(),
  signed_qr      text not null,
  payload        jsonb not null,
  status         text not null default 'active' check (status in ('active','cancelled')),
  cancel_reason  text check (cancel_reason in ('1','2','3','4')),
  cancel_remark  text,
  cancelled_at   timestamptz,
  created_by     uuid references app_user(id) on delete set null
);
create unique index if not exists einvoice_active on einvoice (voucher_id) where status = 'active';
create index if not exists einvoice_company on einvoice (company_id, voucher_id);
insert into setting_default (key, value, section, label, help) values
('gst.einv_30day','false','GST','e-invoice within 30 days','On if turnover is ₹10 crore or more: the IRP refuses invoices more than 30 days old (from 1 April 2025)')
on conflict (key) do nothing;
update setting_default set editable = true, options = '["true","false"]' where key = 'gst.einv_30day';
