-- Removing a company removes its vouchers before its projects: links from projects to invoices let go.
alter table project_task drop constraint project_task_billed_voucher_id_fkey, add constraint project_task_billed_voucher_id_fkey foreign key (billed_voucher_id) references voucher(id) on delete set null;
alter table timesheet drop constraint timesheet_billed_voucher_id_fkey, add constraint timesheet_billed_voucher_id_fkey foreign key (billed_voucher_id) references voucher(id) on delete set null;
alter table project_bill drop constraint project_bill_voucher_id_fkey, add constraint project_bill_voucher_id_fkey foreign key (voucher_id) references voucher(id) on delete cascade;
alter table bill_of_entry drop constraint bill_of_entry_voucher_id_fkey, add constraint bill_of_entry_voucher_id_fkey foreign key (voucher_id) references voucher(id) on delete set null;
alter table bill_of_entry drop constraint bill_of_entry_purchase_id_fkey, add constraint bill_of_entry_purchase_id_fkey foreign key (purchase_id) references voucher(id) on delete set null;
alter table commission_run drop constraint commission_run_voucher_id_fkey, add constraint commission_run_voucher_id_fkey foreign key (voucher_id) references voucher(id) on delete set null;
