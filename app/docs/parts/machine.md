| What | Where |
|---|---|
| Computer | Manas's MacBook Air (Apple silicon) |
| The app's copy | `~/Numera-local` (a git clone of `ManasPradhan-Lab/Numera`, kept outside iCloud) |
| Start it | Double-click `Smart Accounting/Numera web app/Start Numera.command`: `git pull`, `npm install`, `npm run db:migrate`, then `scripts/start-mac.sh` (restarts the server) |
| First-time setup | `app/scripts/setup-mac.sh`: installs Node and PostgreSQL (Homebrew), creates the database, runs the tests, starts the app |
| Address | http://localhost:4310 (API and screens on one port, `API_PORT`) |
| Database server | Homebrew PostgreSQL 17 on port 5432 |
| Node | Node 22 or later (26 on the Mac) |
| Settings file | `~/Numera-local/app/.env` (never committed; template `app/.env.example`) |
| Outputs folder | `iCloud Drive/Work/Smart Accounting` (feature Excel, apps Excel, benchmarks, demo videos, these documents) |

Online hosting (Render, DigitalOcean) was tried on 7-Dec and removed on 12-Dec-2026 (PR 65): Numera runs on the Mac only.
