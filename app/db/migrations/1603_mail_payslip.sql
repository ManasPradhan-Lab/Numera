-- FLW-15 payslips by email: mail_log can say which payslip it carried.
alter table mail_log drop constraint mail_log_kind_check;
alter table mail_log add constraint mail_log_kind_check check (kind in ('invoice','reminder','test','statement','receipt','payslip'));
alter table mail_log add column payslip_id uuid references payslip(id) on delete set null;
create index mail_log_payslip on mail_log (payslip_id) where payslip_id is not null;
