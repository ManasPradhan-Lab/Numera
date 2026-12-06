-- Numera 023: removing a whole company deletes orders, lines, godowns and items in one go; check these links at commit, not part-way through.
alter table trade_doc_line alter constraint trade_doc_line_godown_id_fkey deferrable initially deferred;
alter table trade_doc_line alter constraint trade_doc_line_item_id_fkey deferrable initially deferred;
alter table trade_doc_line alter constraint trade_doc_line_from_doc_id_fkey deferrable initially deferred;
alter table voucher_item alter constraint voucher_item_from_doc_id_fkey deferrable initially deferred;
alter table trade_doc alter constraint trade_doc_party_ledger_id_fkey deferrable initially deferred;
alter table trade_doc alter constraint trade_doc_branch_id_fkey deferrable initially deferred;
