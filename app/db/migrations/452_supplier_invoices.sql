-- Numera 452: VMS-03 invoice integration. Invoices a supplier sends in from its portal login (made from a purchase order,
-- or with its e-invoice: IRN, signed QR or JSON), or that the buyer imports from an e-invoice JSON / QR. Checked, then booked
-- as a purchase bill in one step.
create table if not exists vms_invoice (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references company(id) on delete cascade,
  ledger_id    uuid not null references ledger(id) deferrable initially deferred,
  number       text not null,
  source       text not null check (source in ('portal_po','portal_einv','buyer_einv')),
  po_id        uuid references trade_doc(id) deferrable initially deferred,
  invoice_no   text not null,
  no_norm      text not null,
  invoice_date date not null,
  irn          text,
  ack_no       text,
  ack_date     text,
  signed_qr    text,
  einv         jsonb,
  lines        jsonb not null default '[]',   -- [{po_line_no, item_id, description, hsn, qty, uqc, rate, discount_pct, taxable, gst_rate, tax}]
  taxable      numeric(16,2) not null default 0,
  tax          numeric(16,2) not null default 0,
  total        numeric(16,2) not null,
  file_name    text,
  file_mime    text,
  file_data    bytea,
  checks       jsonb not null default '[]',
  status       text not null default 'submitted' check (status in ('submitted','booked','rejected')),
  reason       text,
  voucher_id   uuid references voucher(id) on delete set null,
  login_id     uuid references vendor_login(id) on delete set null,
  created_by   uuid references app_user(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (company_id, number)
);
create unique index if not exists vms_invoice_no_norm on vms_invoice (company_id, ledger_id, no_norm) where status <> 'rejected';
create unique index if not exists vms_invoice_irn on vms_invoice (company_id, lower(irn)) where irn is not null and status <> 'rejected';
create index if not exists vms_invoice_open on vms_invoice (company_id, status);
