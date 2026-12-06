-- Numera 007: removing a user keeps the vouchers they entered (created_by becomes empty).
alter table voucher drop constraint voucher_created_by_fkey;
alter table voucher add constraint voucher_created_by_fkey foreign key (created_by) references app_user(id) on delete set null;
create index if not exists voucher_company_date on voucher (company_id, date);
create index if not exists voucher_line_ledger on voucher_line (ledger_id);
create index if not exists bill_ref_line on bill_ref (voucher_line_id);
-- Deleting a whole company removes its vouchers and ledgers together: check these links at the end of the statement.
alter table voucher_line alter constraint voucher_line_ledger_id_fkey deferrable initially deferred;
alter table voucher alter constraint voucher_voucher_type_id_fkey deferrable initially deferred;
alter table voucher alter constraint voucher_series_id_fkey deferrable initially deferred;
alter table voucher alter constraint voucher_party_ledger_id_fkey deferrable initially deferred;
alter table cost_allocation alter constraint cost_allocation_cost_centre_id_fkey deferrable initially deferred;
