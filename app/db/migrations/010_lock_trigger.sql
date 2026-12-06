-- Numera 010: the lock date guards the accounting content of a voucher. It does not block
-- (a) removing a user (created_by becomes empty) or (b) deleting a whole company.
create or replace function voucher_lock_trg() returns trigger language plpgsql as $$
declare lk date;
begin
  if not exists (select 1 from company where id = coalesce(new.company_id, old.company_id)) then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' and (new.date, new.status, new.is_optional, new.voucher_type_id, new.number, new.reverse_on, new.party_ledger_id, new.narration, new.ref_no, new.ref_date)
     is not distinct from (old.date, old.status, old.is_optional, old.voucher_type_id, old.number, old.reverse_on, old.party_ledger_id, old.narration, old.ref_no, old.ref_date) then
    return new;
  end if;
  lk := company_lock_date(coalesce(new.company_id, old.company_id));
  if lk is not null then
    if (tg_op in ('UPDATE','DELETE') and old.date <= lk) or (tg_op in ('INSERT','UPDATE') and new.date <= lk) then
      raise exception 'Books are locked up to %; this voucher cannot be changed', lk;
    end if;
  end if;
  return coalesce(new, old);
end $$;
