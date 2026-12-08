# WhatsApp Business API (module `whatsapp`)

One WhatsApp service for every Numera module. Sellable alone, in a bundle (trading, services presets) or with the full ERP.

- Code: `server/src/wa/` (common, adapters, erp = only reader of other modules' tables, service = `waSend`, hook, setup, inbox, send, commerce, reports, index). Screen `web/src/screens/whatsapp.tsx`; button helper `web/src/lib/wa.tsx`.
- Tables: `wa_*` (migration 1200) plus Marketing's `mkt_provider`, `mkt_template`, `mkt_contact`, `mkt_consent_log`, `mkt_suppression`.
- Providers: Meta Cloud API, Gupshup, Interakt, WATI adapters; test mode by default, nothing paid.
- Webhook `/api/wa-pub/hook/<token>`; Marketing's provider hook also passes WhatsApp traffic to the inbox.
- Hooks for other modules: `app.waInbound`, `app.waTicketReply`, `app.waOtp`, `app.waOtpCheck`.
- Specs WA-01..10 in docs/specs. Benchmark: scripts/wa-benchmark.py.
