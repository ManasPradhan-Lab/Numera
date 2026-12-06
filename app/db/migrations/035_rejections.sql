-- INV-13: goods rejected by a customer after a delivery challan (rejection in), and goods sent back to a supplier after a GRN, before the bill (rejection out).
alter table trade_doc drop constraint if exists trade_doc_kind_check;
alter table trade_doc add constraint trade_doc_kind_check check (kind in ('quotation','sales_order','delivery_challan','purchase_order','goods_receipt','rejection_in','rejection_out'));
alter table stock_move drop constraint if exists stock_move_kind_check;
alter table stock_move add constraint stock_move_kind_check check (kind in ('opening','purchase','sale','sales_return','purchase_return','transfer','adjust','challan_out','goods_receipt','consume','produce','rejection_in','rejection_out'));
