-- Numera 050: TDS (section 393) and TCS (section 394) under the Income-tax Act 2025: entries made on bills and invoices,
-- lower or nil deduction certificates (section 395), the TCS nature on a party, and the settings that switch them on.
alter table ledger add column if not exists tcs_code text;
create table if not exists tds_entry (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  voucher_id     uuid not null references voucher(id) on delete cascade,
  kind           text not null check (kind in ('tds','tcs')),
  party_ledger_id uuid not null references ledger(id),
  nature         text not null,            -- key in the catalogue (contract, professional, scrap ...)
  pay_code       text not null,            -- payment code for the quarterly statement (1023, 1027, 1073 ...)
  date           date not null,
  amount_paid    numeric(16,2) not null,   -- this bill's amount (base)
  base           numeric(16,2) not null,   -- amount tax is worked on (can include earlier bills when a yearly limit is crossed)
  rate           numeric(7,4) not null,
  tax            numeric(16,2) not null,
  pan            text,
  reason         text not null,            -- normal, no_pan, lower_cert, below_limit, limit_crossed, over_limit
  cert_id        uuid,
  note           text,
  unique (voucher_id, kind)
);
create index if not exists tds_entry_party on tds_entry(company_id, party_ledger_id, nature, date);
create table if not exists tds_cert (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references company(id) on delete cascade,
  party_ledger_id uuid not null references ledger(id) on delete cascade,
  nature         text not null,
  cert_no        text not null,
  rate           numeric(7,4) not null check (rate >= 0),
  valid_from     date not null,
  valid_to       date not null check (valid_to >= valid_from),
  limit_amount   numeric(16,2) not null check (limit_amount > 0),
  created_at     timestamptz not null default now(),
  unique (company_id, cert_no)
);
alter table tds_entry drop constraint if exists tds_entry_cert_fk;
alter table tds_entry add constraint tds_entry_cert_fk foreign key (cert_id) references tds_cert(id) on delete set null;
insert into setting_default (key, value, section, label, help) values
('tds.tan','""','TDS','TAN','Tax deduction account number (e.g. PNES12345A): printed on certificates and the quarterly statements'),
('tds.on','true','TDS','Deduct TDS on bills','Work out TDS on purchase bills from the supplier''s TDS nature'),
('tds.goods_purchase','false','TDS','TDS on purchase of goods (0.1%)','On if last year''s turnover was above ₹10 crore: TDS on purchases from a seller above ₹50 lakh in the year')
on conflict (key) do nothing;
update setting_default set editable = true where key in ('tds.tan','tds.on','tds.goods_purchase');
