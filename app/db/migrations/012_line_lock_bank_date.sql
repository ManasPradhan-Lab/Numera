-- Numera 012: marking the bank date (reconciliation) does not change the accounts, so it is allowed in a locked period.
create or replace function voucher_line_lock_trg() returns trigger language plpgsql as $$
declare vd date; cid uuid; lk date;
begin
  if tg_op = 'UPDATE' and (new.voucher_id, new.line_no, new.ledger_id, new.dr, new.cr, new.narration)
     is not distinct from (old.voucher_id, old.line_no, old.ledger_id, old.dr, old.cr, old.narration) then
    return new;
  end if;
  select date, company_id into vd, cid from voucher where id = coalesce(new.voucher_id, old.voucher_id);
  lk := company_lock_date(cid);
  if lk is not null and vd <= lk then
    raise exception 'Books are locked up to %; this voucher cannot be changed', lk;
  end if;
  return coalesce(new, old);
end $$;
