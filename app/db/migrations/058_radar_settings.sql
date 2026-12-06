-- Numera 058: turnover figures the compliance radar (AI-12) needs when the books here do not hold the earlier years.
insert into setting_default (key, value, section, label, help) values
('gst.aato_prev','0','GST','Turnover of last year ₹','Aggregate turnover of the last financial year for all GSTINs on the PAN, if these books do not have that year. Used for e-invoicing, the 30-day IRP rule, HSN digits and TDS on goods'),
('gst.aato_peak','0','GST','Highest yearly turnover since 2017-18 ₹','e-invoicing applies for good once any year from 2017-18 crossed ₹5 crore (all GSTINs on the PAN)')
on conflict (key) do nothing;
update setting_default set editable = true where key in ('gst.aato_prev','gst.aato_peak');
