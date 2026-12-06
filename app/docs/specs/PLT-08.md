# PLT-08 Open API and integrations (screen API1, Settings > Setup)
_Written from the rules as built and tested, 6 Dec 2026._

## What it does
- API keys: the owner makes a key for an app (shop website, bank feed, spreadsheet, automation tool), read only or read and write. The key acts as the owner in this company. It is shown once; only a hash is kept. Last use is shown; a key can be revoked.
- Every existing /api address works with `Authorization: Bearer nmk_...`, with the same checks as on screen (GST, credit limit, lock date, approvals). A read key can only GET. Keys cannot manage keys or webhooks, users, sessions, backups, desktop sync, company split or signatures.
- Webhooks: an https address and the events to follow (voucher or invoice saved, changed, cancelled, posted; ledger added or changed; item added or changed; order, quotation or challan saved). The event is queued in the same database transaction as the change, so a refused or rolled-back change sends nothing.
- Each delivery is a JSON POST with `X-Numera-Event`, `X-Numera-Delivery` and `X-Numera-Signature: t=<unix time>,v1=<HMAC-SHA256(secret, time + "." + body)>`. The secret is shown once.
- Failed deliveries are retried after 1, 5, 30 minutes, 2 and 12 hours, then marked failed (Retry sends them again). Test sends a test event; webhooks can be paused.
- Addresses inside private networks (10.x, 192.168.x, 127.x, link-local, IPv6 private) are refused, checked again on every send, and redirects are not followed.
- The screen lists the main API addresses with what they do and a curl example.

## Not yet
- Ready-made connectors for Shopify, WooCommerce, Amazon and Flipkart orders (they can use the API and webhooks now), OAuth for third-party apps, per-key rate limits.
