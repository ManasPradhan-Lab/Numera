-- Numera 401: PLT-32 approvals with amount limits for expense claims too, the employee's manager as an approver,
-- delegation while an approver is away, and escalation of entries left waiting.
alter table approval_rule drop constraint if exists approval_rule_doc_type_check;
alter table approval_rule add constraint approval_rule_doc_type_check check (doc_type in ('purchase_order','sales_order','purchase','payment','sales_discount','expense_claim'));
alter table approval_request drop constraint if exists approval_request_doc_table_check;
alter table approval_request add constraint approval_request_doc_table_check check (doc_table in ('voucher','trade_doc','expense_claim'));
alter table approval_request add column if not exists escalated_at timestamptz;

create table if not exists approval_delegate (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references company(id) on delete cascade,
  from_user   uuid not null references app_user(id) on delete cascade,   -- the approver who is away
  to_user     uuid not null references app_user(id) on delete cascade,   -- who decides for them meanwhile
  from_date   date not null,
  to_date     date not null,
  note        text,
  created_by  uuid references app_user(id) on delete set null,
  created_at  timestamptz not null default now(),
  check (from_user <> to_user), check (to_date >= from_date)
);
create index if not exists approval_delegate_active on approval_delegate (company_id, to_user, from_date, to_date);

insert into setting_default (key, value, section, label, help) values
('appr.escalate_hours', '24', 'Approvals', 'Escalate after (hours)', 'An entry waiting longer than this is escalated: the owner is told on the phone and it is marked Escalated. 0 = never.')
on conflict (key) do nothing;
update setting_default set editable = true where key = 'appr.escalate_hours';
