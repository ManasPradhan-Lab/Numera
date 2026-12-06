-- Removing a user keeps the leads and notes they wrote.
alter table lead drop constraint lead_created_by_fkey, add constraint lead_created_by_fkey foreign key (created_by) references app_user(id) on delete set null;
alter table lead_activity drop constraint lead_activity_user_id_fkey, add constraint lead_activity_user_id_fkey foreign key (user_id) references app_user(id) on delete set null;
