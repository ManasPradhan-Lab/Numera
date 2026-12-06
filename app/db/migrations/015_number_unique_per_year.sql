-- Numera 015: a voucher number must be unique within its voucher type and financial year (numbers restart each year).
drop index if exists voucher_number;
create index voucher_number_lookup on voucher (company_id, voucher_type_id, number) where number is not null;
create or replace function voucher_number_unique_trg() returns trigger language plpgsql as $$
begin
  if new.number is null or new.status = 'cancelled' then return new; end if;
  if exists (select 1 from voucher v join fiscal_year f on f.company_id = v.company_id and v.date between f.starts_on and f.ends_on
             join fiscal_year g on g.id = f.id and new.date between g.starts_on and g.ends_on
             where v.company_id = new.company_id and v.voucher_type_id = new.voucher_type_id and v.number = new.number and v.id <> new.id and v.status <> 'cancelled') then
    raise exception 'Voucher number % is already used in this financial year', new.number;
  end if;
  return new;
end $$;
create trigger voucher_number_unique before insert or update of number, date, status, voucher_type_id on voucher
  for each row execute function voucher_number_unique_trg();
