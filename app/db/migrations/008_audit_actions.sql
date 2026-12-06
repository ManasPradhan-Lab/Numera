-- Numera 008: more audit actions (optional voucher made regular, lock date, closing stock, year-end close, password change).
alter table audit_log drop constraint audit_log_action_check;
alter table audit_log add constraint audit_log_action_check check (action in
  ('insert','update','delete','post','cancel','login','export','regular','lock','closing_stock','year_close','password'));
