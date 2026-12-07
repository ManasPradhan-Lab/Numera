-- Regression fix (BUG-44): incentive receipts are kept with their voucher, so a cancelled receipt no longer counts as received.
-- Named 155a so it runs right after 155_exim.sql and before the next numbered migration.
alter table shipping_bill add column incentive_receipts jsonb not null default '[]';   -- [{voucher_id, kind: rodtep|drawback, amount}]
