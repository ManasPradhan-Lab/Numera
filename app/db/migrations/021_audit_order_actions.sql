-- Numera 021: audit actions for orders (approve a purchase order, short-close an order).
alter table audit_log drop constraint audit_log_action_check;
alter table audit_log add constraint audit_log_action_check check (action in
  ('insert','update','delete','post','cancel','login','export','regular','lock','closing_stock','year_close','password','approve','close'));
