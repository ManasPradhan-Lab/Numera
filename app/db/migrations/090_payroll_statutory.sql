-- HR-03 PF, ESI, professional tax and labour welfare fund: settings and the record of statutory dues paid.
insert into setting_default (key, value, section, label, help) values
('hr.pf_full_wages','false','Payroll','PF on full wages','false = PF on wages up to the ceiling (Rs 15,000; Rs 25,000 from 17 Sep 2026). true = employee and employer EPF on full wages (EPS stays on the ceiling)'),
('hr.pt_slabs','{}','Payroll','Professional tax slabs (own)','Only for a state Numera has no slabs for, or when a state changes them: {"33": [[21000,0],[30000,135],[999999999,180]]} = monthly gross up to, tax'),
('hr.lwf','{"27":{"months":[6,12],"ee":25,"er":75},"29":{"months":[12],"ee":50,"er":100}}','Payroll','Labour welfare fund','By state: months deducted, employee and employer amount. Check the amounts with your state''s current rules')
on conflict (key) do nothing;
update setting_default set editable = true where key in ('hr.pf_full_wages','hr.pt_slabs','hr.lwf');

create table statutory_payment (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  kind        text not null check (kind in ('pf','esi','pt','lwf')),
  month       text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount      numeric(14,2) not null,
  ref_no      text,
  voucher_id  uuid references voucher(id) on delete set null,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index statutory_payment_month on statutory_payment (company_id, kind, month);
