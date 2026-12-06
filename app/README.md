# Numera web app

Smart accounting and compliance for Indian MSMEs. This folder is the real app (the repo root holds the public prototype site).

## Run it on a Mac
```bash
cd app
bash scripts/setup-mac.sh      # first time: installs Node 22 + PostgreSQL 16, creates the database, runs tests, starts the app
npm start                      # later runs
```
Open http://localhost:4310 . Build progress: http://localhost:4310/#/progress (code BP01).

## What is where
| Folder | What |
|---|---|
| `db/migrations` | Database tables, one numbered SQL file per change. Never edit an applied file; add a new one. |
| `db/seed` | Reference data (GST states, units, rates, chart of accounts, voucher types, settings, roles) and a demo company. Safe to re-run. |
| `server/src` | Fastify API (`app.ts`) and the progress engine (`progress.ts`). |
| `web/css/theme.css` | The ONE file for fonts, colours and sizes. Other CSS uses its tokens only (the progress screen checks this). |
| `web/` | Screens: top menu + left sidebar shell, Home, Build Progress, Settings. |
| `tests` | Database guard tests (`npm test`). Results feed the progress screen. |
| `progress/` | `features.json` (164 features and the evidence each needs), `stages.json`, `log.json` (build log), `reviews.json` (CA sign-offs). |

## Commands
- `npm run db:migrate`: apply new migrations and seeds
- `npm test`: run tests, save results for the progress screen
- `npm run progress`: progress summary in the terminal
- `npm run progress:snapshot`: one-file HTML copy of the progress screen (`progress/out/`)

## How progress is measured
A feature moves only when the app proves a step: its tables exist in the database, its API routes are registered,
its screen file exists, its tests pass, it has a written spec, and a CA has signed it off. Weights: spec 10, database 20,
API 20, screen 25, tests 15, CA review 10. Nothing is typed in by hand except the build log and CA sign-offs.

## Stack
TypeScript on Node 22, PostgreSQL 16, Fastify. Screens move to React + Vite next (thin Windows client later with Tauri).
Analytics later in Python against the same database. Hosting: local for now, Render later.
