-- Numera 014: number series restart each financial year (GST invoices must be unique within a year, max 16 characters),
-- {FY} in a prefix or suffix becomes the year (for example SI/{FY}/ gives SI/26-27/0001), and branch or GSTIN series are chosen first.
create table number_counter (
  series_id       uuid not null references number_series(id) on delete cascade,
  fiscal_year_id  uuid not null references fiscal_year(id) on delete cascade,
  next_no         int not null default 1,
  primary key (series_id, fiscal_year_id)
);
-- carry the counters already used into the year of each series' latest voucher
insert into number_counter (series_id, fiscal_year_id, next_no)
select s.id, f.id, s.next_no from number_series s
join lateral (select max(v.date) d from voucher v where v.series_id = s.id) last on last.d is not null
join fiscal_year f on f.company_id = s.company_id and last.d between f.starts_on and f.ends_on
where s.next_no > 1
on conflict do nothing;

create or replace function next_voucher_number(s_id uuid, d date) returns text language plpgsql as $$
declare s number_series; fy fiscal_year; n int; tag text; pre text; suf text;
begin
  select * into s from number_series where id = s_id for update;
  select * into fy from fiscal_year where company_id = s.company_id and d between starts_on and ends_on;
  if s.reset_yearly and fy.id is not null then
    insert into number_counter (series_id, fiscal_year_id) values (s.id, fy.id) on conflict do nothing;
    update number_counter set next_no = next_no + 1 where series_id = s.id and fiscal_year_id = fy.id returning next_no - 1 into n;
  else
    n := s.next_no;
    update number_series set next_no = next_no + 1 where id = s.id;
  end if;
  tag := case when fy.id is null then '' else to_char(fy.starts_on, 'YY') || '-' || to_char(fy.ends_on, 'YY') end;
  pre := replace(s.prefix, '{FY}', tag); suf := replace(s.suffix, '{FY}', tag);
  return pre || lpad(n::text, s.pad, '0') || suf;
end $$;

-- the one-argument form keeps working (today's date)
create or replace function next_voucher_number(s_id uuid) returns text language sql as $$ select next_voucher_number(s_id, current_date) $$;
