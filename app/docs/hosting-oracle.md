# Numera on Oracle Cloud (numera.medoraerp.in)

Chosen 15 Dec 2026, same way as Nivi (`~/Projects/nivi/docs/09-oracle-hosting.md`). One free Oracle Arm server
in the account's home region (Singapore), Docker Compose with three services:

| Service | What |
|---|---|
| `db` | PostgreSQL 17 with pgvector (`pgvector/pgvector:pg17`; deploy.sh switches an older `postgres:17` server over once, same data), volume `numera-pg`, no public port. The only live database. |
| `numera` | This app, built from `app/Dockerfile` (Node 22). Every start runs `db/migrate.ts`, then the server on :4310. |
| `caddy` | HTTPS for numera.medoraerp.in (automatic Let's Encrypt), proxies to `numera:4310`. |

Server folder `/opt/numera/`: `compose.yaml`, `Caddyfile`, `numera.env` (secrets, mode 600), `db.env` (DB password,
made on the server), `backup.sh`, `backups/`, `src/` (the code), `src.old/` (previous deploy).

## From the Mac (`~/Numera-local/app`)

1. `cp deploy/oracle/numera-oracle.env.example config.env.oracle` (git-ignored) and fill `IP`, `OWNER_EMAIL`, `OWNER_NAME`, `OWNER_PASSWORD` (new, not the Mac one).
2. `deploy/oracle/setup.sh` once: Docker, iptables 80/443 (Oracle's Ubuntu blocks them), 2 GB swap, unattended upgrades,
   DB password, nightly server backup (02:00 IST, 7 kept), Caddy + compose; fills `DATABASE_URL` and `SESSION_SECRET`
   in `config.env.oracle`, then deploys.
3. `deploy/oracle/move-mac-data.sh` once: dumps the Mac database, restores it on the server, locks the demo sign-ins
   (@numera.ai, demo@numera.local) and resets the owner to `OWNER_PASSWORD`.
4. `deploy/oracle/setup-mac-backup.sh` once: launchd job 02:45 pulls `numera-online-YYYY-MM-DD.dump` into
   `Smart Accounting/Numera backups/online/` (30 kept).
5. **Push to cloud**: `deploy/oracle/deploy.sh` sends the Mac's current code (keep `~/Numera-local` on latest main),
   rebuilds, migrates, restarts and waits for https to answer. Only when Manas says so.

Online, `DEMO_USERS=off` and no `DEMO_PASSWORD`: no demo sign-ins.

## Handy

- Logs: `ssh -i ~/.ssh/oracle-numera.key ubuntu@IP 'cd /opt/numera && sudo docker compose logs --tail 100 numera'`
- psql: `ssh … 'cd /opt/numera && sudo docker compose exec db psql -U numera -d numera'`
- Restore a dump: `ssh … 'cd /opt/numera && sudo docker compose exec -T db pg_restore -U numera -d numera --clean --if-exists --no-owner' < file.dump`
- Roll back code: `ssh … 'cd /opt/numera && rm -rf src && mv src.old src && sudo docker compose up -d --build numera'`
