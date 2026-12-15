-- FLW-08 statement of account and FLW-09 receipt by email or WhatsApp: two more kinds of message in the sent log (ML02).
alter table mail_log drop constraint mail_log_kind_check;
alter table mail_log add constraint mail_log_kind_check check (kind in ('invoice','reminder','test','statement','receipt'));
