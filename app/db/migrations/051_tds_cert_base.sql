-- Numera 051: the part of a bill's TDS base taken at a lower deduction certificate's rate (the rest goes at the normal rate).
alter table tds_entry add column if not exists cert_base numeric(16,2) not null default 0;
