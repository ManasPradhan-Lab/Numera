-- PRN-11: the Importer-Exporter Code (IEC, 10 characters from DGFT) printed on export invoices and packing lists.
alter table company add column if not exists iec text;
