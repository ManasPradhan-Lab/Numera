#!/bin/bash
# Start (or restart) Numera on this Mac in the background: http://localhost:4310
# Run from the app folder:   bash scripts/start-mac.sh
set -e
cd "$(dirname "$0")/.."
# Use whichever PostgreSQL (16 or newer) is already running; start Homebrew's only if none answers.
if ! (pg_isready -q 2>/dev/null || nc -z localhost 5432 2>/dev/null); then
  for v in 17 16; do brew list postgresql@$v >/dev/null 2>&1 && { brew services start postgresql@$v >/dev/null 2>&1; sleep 3; break; }; done
fi
pkill -f "tsx server/src/index.ts" 2>/dev/null || true
npx vite build >/dev/null
nohup npx tsx server/src/index.ts > numera-server.log 2>&1 &
for i in $(seq 1 30); do curl -s http://localhost:4310/api/health >/dev/null 2>&1 && break; sleep 1; done
echo "Numera is running at http://localhost:4310  (log: numera-server.log)"
echo "Sign in as demo@numera.local with the DEMO_PASSWORD in your .env file"
open http://localhost:4310 2>/dev/null || true
