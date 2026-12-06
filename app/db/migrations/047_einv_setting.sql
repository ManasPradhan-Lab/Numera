-- Numera 047: yes/no settings take no options list.
update setting_default set options = null where key = 'gst.einv_30day';
