# Where Numera runs

Numera runs on the Mac only. It is not hosted online (the DigitalOcean demo was removed on 12 Dec 2026, and Render was never used).

- Setup on a new Mac: `scripts/setup-mac.sh` (installs Node and PostgreSQL, builds the database, starts the app).
- Day to day: double-click `Start Numera.command` (git pull, npm install, `db:migrate`, `scripts/start-mac.sh`), then open http://localhost:4310.
- Settings and passwords live in `app/.env` on the Mac (see `.env.example`).

## Your own sign-in

Set `OWNER_EMAIL` (and optionally `OWNER_NAME`) and `OWNER_PASSWORD` (10+ characters, letters and numbers) in `app/.env`. The next `db:migrate` adds that user with the same companies and owner role as the demo owner. It sets the password only while the user has none, so a password changed in the app is kept.

## Demo sign-ins per app

`db:migrate` adds one sign-in per job and module to the demo company (list and links: `docs/apps.md`, `npm run apps:xlsx`). Set `DEMO_USERS_PASSWORD` in `app/.env` to use a password other than the default (the default is in this public repo). `DEMO_USERS=off` adds none.
