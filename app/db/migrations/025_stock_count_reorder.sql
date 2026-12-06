-- Numera 025: physical stock count (PS01) as a stock document, and reorder quantity + usual supplier on items (RO01).
alter table stock_doc alter column to_godown_id drop not null;
alter table stock_doc drop constraint if exists stock_doc_kind_check;
alter table stock_doc add constraint stock_doc_kind_check check (kind in ('transfer','count'));
alter table stock_doc drop constraint if exists stock_doc_check;
alter table stock_doc add constraint stock_doc_check check (kind = 'count' or (to_godown_id is not null and from_godown_id <> to_godown_id));
alter table item add column if not exists reorder_qty numeric(18,3);
alter table item add column if not exists supplier_id uuid references ledger(id) on delete set null;
