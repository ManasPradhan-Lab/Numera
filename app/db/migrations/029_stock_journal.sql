-- Numera 029: stock journal (SJ01): raw material consumed and goods produced in one document, or consumption alone.
alter table stock_doc drop constraint if exists stock_doc_kind_check;
alter table stock_doc add constraint stock_doc_kind_check check (kind in ('transfer','count','journal'));
alter table stock_doc drop constraint if exists stock_doc_check;
alter table stock_doc add constraint stock_doc_check check (kind in ('count','journal') or (to_godown_id is not null and from_godown_id <> to_godown_id));
alter table stock_doc add column if not exists purpose text;
alter table stock_doc add column if not exists extra_cost numeric(18,2);
alter table stock_move drop constraint if exists stock_move_kind_check;
alter table stock_move add constraint stock_move_kind_check check (kind in ('opening','purchase','sale','sales_return','purchase_return','transfer','adjust','challan_out','goods_receipt','consume','produce'));
