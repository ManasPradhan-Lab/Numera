-- Numera 009: removing a user keeps company settings they changed (updated_by becomes empty).
alter table company_setting drop constraint company_setting_updated_by_fkey;
alter table company_setting add constraint company_setting_updated_by_fkey foreign key (updated_by) references app_user(id) on delete set null;
