# EDN-01 Cloud web app

## What it does
Numera runs as a web app: a Fastify API and PostgreSQL 16, with React screens served from the same server, signed in through the browser. Many companies and users share one server, and each company's data is kept apart by company id on every query.
- The same app runs on Manas's Mac today. Start Numera.command pulls, migrates and restarts it.
- Online hosting (Render) comes later and needs approval, because it is paid.
- `/api/health` reports the database and version.
- The progress page is a snapshot of the same app.

## Tests
- plat.auth
- Screen check of every screen: all.mjs, 0 failures
