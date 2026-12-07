-- HR-07..11: a removed login keeps the records it made (who made them is cleared).
alter table punch_import drop constraint punch_import_created_by_fkey,
  add constraint punch_import_created_by_fkey foreign key (created_by) references app_user(id) on delete set null;
alter table exit_settlement drop constraint exit_settlement_created_by_fkey,
  add constraint exit_settlement_created_by_fkey foreign key (created_by) references app_user(id) on delete set null;
