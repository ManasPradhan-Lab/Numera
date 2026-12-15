#!/bin/bash
# One time: copy the Mac's Numera database (all companies, users, settings) to the empty database on the Oracle server.
#   deploy/oracle/move-mac-data.sh [ssh-key-file]     Run on the Mac from ~/Numera-local/app, after setup.sh.
# Stop entering data on the Mac first. Demo sign-ins (@numera.ai, demo@numera.local) are locked online afterwards.
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; . ./.env; set +a
get() { grep -E "^$1=" config.env.oracle | tail -1 | cut -d= -f2- | tr -d "\"'"; }
IP=$(get IP); KEY="${1:-$HOME/.ssh/oracle-numera.key}"
SSH="ssh -i $KEY -o StrictHostKeyChecking=accept-new ubuntu@$IP"
F="numera-mac-$(date +%Y%m%d-%H%M).dump"
echo "1/4 Dump the Mac database"
pg_dump -Fc --no-owner --no-privileges -f "$HOME/$F" "$DATABASE_URL"
echo "2/4 Stop the online app, restore into the server database"
$SSH "cd /opt/numera && sudo docker compose stop numera"
# Start from an empty schema, so tables made by newer migrations on the server don't clash with the Mac's older set
$SSH "cd /opt/numera && sudo docker compose exec -T db psql -U numera -d numera -v ON_ERROR_STOP=1 -c 'drop schema public cascade; create schema public;'"
$SSH "cd /opt/numera && sudo docker compose exec -T db pg_restore -U numera -d numera --no-owner --no-privileges --exit-on-error" < "$HOME/$F"
echo "3/4 Lock demo sign-ins online; owner gets the online password (OWNER_PASSWORD) instead of the Mac one"
OWNER=$(get OWNER_EMAIL)
$SSH "cd /opt/numera && sudo docker compose exec -T db psql -U numera -d numera -v ON_ERROR_STOP=1 -v owner='$OWNER'" <<'SQL'
update app_user set password_hash = null where email like '%@numera.ai' or email = 'demo@numera.local' or lower(email) = lower(:'owner');
delete from app_session;
SQL
echo "4/4 Start the app (runs any newer migrations)"
$SSH "cd /opt/numera && sudo docker compose up -d numera"
echo "DONE. Mac dump kept at ~/$F. Now compare trial balance online vs the Mac."
