-- Numera 013: MSME status of suppliers (for the 45-day payment rule, Income-tax Act section 43B(h) and MSMED Act section 15).
alter table ledger add column msme_type text check (msme_type in ('micro','small','medium'));
alter table ledger add column udyam_no text;
