-- Numera 005: create a ready-to-use company in one call
-- Copies the Indian chart of accounts, voucher types, number series, default ledgers,
-- settings, first financial year and head office.


create or replace function fy_label(d date) returns text language sql immutable as $$
  select 'FY ' || extract(year from d)::int || '-' || lpad(((extract(year from d)::int + 1) % 100)::text, 2, '0')
$$;

create or replace function create_company(
  p_tenant uuid, p_name text, p_constitution text, p_state char(2), p_books_from date,
  p_industry text default 'trade')
returns uuid language plpgsql as $$
declare
  c uuid; fy_start date; ho uuid; g record;
begin
  insert into company (tenant_id, name, legal_name, constitution, state_code, books_from, industry)
  values (p_tenant, p_name, p_name, p_constitution, p_state, p_books_from, p_industry)
  returning id into c;

  -- groups: parents first (sort order puts primaries before children)
  for g in select * from group_template order by (parent_code is not null), sort loop
    insert into account_group (company_id, code, name, parent_id, nature, affects_gross, schedule3, is_fixed, sort)
    values (c, g.code, g.name,
            (select id from account_group where company_id = c and code = g.parent_code),
            g.nature, g.affects_gross, g.schedule3, true, g.sort);
  end loop;

  -- capital account name follows the constitution
  update account_group set name = case p_constitution
      when 'proprietor' then 'Capital Account'
      when 'partnership' then 'Partners'' Capital'
      when 'llp' then 'Partners'' Contribution'
      when 'huf' then 'Capital Account'
      when 'trust' then 'Corpus Fund'
      when 'society' then 'Corpus Fund'
      else 'Share Capital' end
  where company_id = c and code = 'cap';

  insert into voucher_type (company_id, code, base_type, name, shortcut, affects_books)
  select c, code, code, name, shortcut, affects_books from voucher_type_template;

  insert into number_series (company_id, voucher_type_id, prefix, pad, is_default)
  select c, vt.id, t.prefix, 4, true
  from voucher_type vt join voucher_type_template t on t.code = vt.base_type
  where vt.company_id = c;

  -- default ledgers
  insert into ledger (company_id, group_id, system_code, name)
  select c, (select id from account_group where company_id = c and code = x.gcode), x.sc, x.name
  from (values
    (null,    'pl',        'Profit & Loss A/c'),
    ('cash',  'cash',      'Cash'),
    ('sales', 'sales',     'Sales'),
    ('pur',   'purchase',  'Purchase'),
    ('dt',    'cgst_out',  'Output CGST'),
    ('dt',    'sgst_out',  'Output SGST'),
    ('dt',    'igst_out',  'Output IGST'),
    ('dt',    'cgst_in',   'Input CGST'),
    ('dt',    'sgst_in',   'Input SGST'),
    ('dt',    'igst_in',   'Input IGST'),
    ('dt',    'tds_pay',   'TDS Payable'),
    ('ie',    'round_off', 'Round Off'),
    ('ie',    'bank_chg',  'Bank Charges'),
    ('ii',    'disc_rcvd', 'Discount Received'),
    ('ie',    'disc_alwd', 'Discount Allowed')
  ) as x(gcode, sc, name);

  -- settings start from the defaults
  insert into company_setting (company_id, key, value)
  select c, key, value from setting_default;

  -- first financial year (April to March by default)
  fy_start := make_date(extract(year from p_books_from)::int - case when extract(month from p_books_from) < 4 then 1 else 0 end, 4, 1);
  insert into fiscal_year (company_id, label, starts_on, ends_on)
  values (c, fy_label(fy_start), fy_start, (fy_start + interval '1 year' - interval '1 day')::date);

  insert into branch (company_id, code, name, state_code, is_head_office)
  values (c, 'HO', 'Head Office', p_state, true) returning id into ho;

  insert into godown (company_id, branch_id, name) values (c, ho, 'Main Location');

  insert into audit_log (tenant_id, company_id, entity, entity_id, action, after)
  values (p_tenant, c, 'company', c::text, 'insert', jsonb_build_object('name', p_name));

  return c;
end $$;
