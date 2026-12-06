#!/bin/bash
# One-command local setup for Numera on a Mac.
# Run from the app folder:   bash scripts/setup-mac.sh
# Installs Node 22 and PostgreSQL 16 with Homebrew (if missing), creates the database,
# applies migrations and seed data, runs the tests, then starts Numera at http://localhost:4310
set -e
cd "$(dirname "$0")/.."

if ! command -v brew >/dev/null; then
  echo "Homebrew is needed first. Install it from https://brew.sh then run this again."; exit 1
fi
if ! (command -v node >/dev/null && node -v | grep -qE '^v(2[2-9]|[3-9][0-9])'); then
  brew install node@22
  export PATH="$(brew --prefix node@22)/bin:$PATH"
fi
brew list postgresql@16 >/dev/null 2>&1 || brew install postgresql@16
export PATH="$(brew --prefix postgresql@16)/bin:$PATH"
brew services start postgresql@16
sleep 3

# Local database and user (dev only; password lives in .env, which is never committed)
psql -d postgres -tc "select 1 from pg_roles where rolname='numera'" | grep -q 1 || psql -d postgres -c "create role numera login password 'numera_dev' createdb"
psql -d postgres -tc "select 1 from pg_database where datname='numera'" | grep -q 1 || psql -d postgres -c "create database numera owner numera"

[ -f .env ] || cp .env.example .env
# Make a demo sign-in password once (stays only in your .env)
if grep -q '^DEMO_PASSWORD=$' .env; then
  PW="Numera$(LC_ALL=C tr -dc 'a-z0-9' </dev/urandom | head -c 10)1"
  sed -i '' "s/^DEMO_PASSWORD=$/DEMO_PASSWORD=$PW/" .env
fi
if grep -q '^SESSION_SECRET=change-me$' .env; then
  SS="$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c 48)"
  sed -i '' "s/^SESSION_SECRET=change-me$/SESSION_SECRET=$SS/" .env
fi
npm install
npm run db:migrate
[ "$1" = "--skip-tests" ] || npm test
npm run progress
bash scripts/start-mac.sh
