-- Numera 022: a removed user does not block removing documents they made or approved (same as vouchers).
alter table trade_doc drop constraint if exists trade_doc_approved_by_fkey;
alter table trade_doc add constraint trade_doc_approved_by_fkey foreign key (approved_by) references app_user(id) on delete set null;
alter table trade_doc drop constraint if exists trade_doc_created_by_fkey;
alter table trade_doc add constraint trade_doc_created_by_fkey foreign key (created_by) references app_user(id) on delete set null;
