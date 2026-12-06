-- Numera 053: compliance calendar (PLT-04): filings marked done, with the date and acknowledgement (ARN) number.
create table if not exists compliance_done (
  company_id  uuid not null references company(id) on delete cascade,
  key         text not null,                -- e.g. GSTR1|27AABCS1234F1ZR|2026-11, TDS140|2026-07, ADVTAX|2026-12-15
  done_on     date not null,
  ref         text,
  done_by     uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  primary key (company_id, key)
);
insert into setting_default (key, value, section, label, help) values
('it.tax_audit','false','Income Tax','Tax audit applies','On if the books need a tax audit (turnover above the limit): return due 31 October and the audit report by 30 September. Companies always file by 31 October')
on conflict (key) do nothing;
update setting_default set editable = true where key = 'it.tax_audit';
