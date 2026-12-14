No password, key or token is kept in the repository (it is public). Where each one lives:

| Secret | Where it lives |
|---|---|
| Database password | `DATABASE_URL` in `app/.env` on the Mac |
| Signing secret | `SESSION_SECRET` in `app/.env` (signs booking links, payment test hooks and keys) |
| Demo owner password | `DEMO_PASSWORD` in `app/.env` (used once, while the demo owner has none) |
| Your own sign-in | `OWNER_EMAIL`, `OWNER_PASSWORD` in `app/.env` (used once; a password changed in the app is kept) |
| Demo sign-ins per app | `DEMO_USERS_PASSWORD` in `app/.env` (else the public default; set it before showing anyone) |
| AI | `ANTHROPIC_API_KEY` (or `ANTHROPIC_AUTH_TOKEN`) in `app/.env` |
| Company SMTP (invoice mail, reminders) | Settings › Mail, stored per company in the database |
| WhatsApp Business API token | WhatsApp › Settings, stored per company in the database |
| e-Invoice / e-Way Bill (GSP) logins | Settings › Integrations, stored per company in the database (practice mode until a GSP is signed up) |
| Payment gateway keys (customer portal) | Customer Portal › Portal Settings, per company |
| Marketplace keys (eCommerce sync) | eCommerce › Channels, per company |
| Web push keys | Made by the server on first use (`push_vapid` table) |
| GitHub Pages demo | `PAGES_USER`, `PAGES_PASSWORD` only while recording the demo (a demo sign-in) |
