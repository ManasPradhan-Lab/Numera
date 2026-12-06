-- Numera 038: GSTR-1 needs the HSN digits the company must report (4 up to ₹5 crore turnover, 6 above) and the B2C large invoice limit.
insert into setting_default (key, value, section, label, help) values
('gst.hsn_digits','"4"','GST','HSN digits to report','4 if last year''s turnover was up to ₹5 crore, 6 above (Notification 78/2020-CT)'),
('gst.b2cl_limit','100000','GST','B2C large invoice limit ₹','Inter-state invoices to unregistered buyers above this go to GSTR-1 table 5 (₹1,00,000 from 1 Aug 2024)')
on conflict (key) do nothing;
update setting_default set editable = true where key in ('gst.hsn_digits','gst.b2cl_limit');
update setting_default set options = '["4","6"]' where key = 'gst.hsn_digits';
