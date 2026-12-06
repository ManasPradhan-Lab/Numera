-- Demo company so every screen has something to show. Runs only when no company exists.
do $$
declare t uuid; c uuid; u uuid;
begin
  if exists (select 1 from company) then return; end if;
  insert into tenant (name) values ('Numera demo') returning id into t;
  insert into app_user (tenant_id, email, name, status) values (t, 'demo@numera.local', 'Demo Owner', 'active') returning id into u;
  c := create_company(t, 'Sharma Traders Pvt Ltd', 'pvt_ltd', '27', '2026-04-01', 'trade');
  insert into user_company (user_id, company_id, role_id) values (u, c, (select id from role where tenant_id is null and code = 'owner'));
  insert into gst_registration (company_id, gstin, state_code, legal_name, valid_from)
  values (c, '27AABCS1234F1Z5', '27', 'Sharma Traders Pvt Ltd', '2026-04-01');
end $$;
