#!/usr/bin/env bash
# Whole-database backup for a Numera server (all companies, users and settings), for the machine that hosts it.
# The app itself already keeps daily company backups (Backup and Restore, BK01); this is the second line of safety.
# Usage: scripts/backup-db.sh [folder]   (default ~/Numera Backups). Keeps the last 14 files.
# Daily on a Mac: crontab -e, then add:  30 23 * * * cd "/path/to/Numera/app" && scripts/backup-db.sh
# Restore (into an empty database):      pg_restore --clean --if-exists -d "$DATABASE_URL" "<file>.dump"
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; [ -f .env ] && . ./.env; set +a
: "${DATABASE_URL:?DATABASE_URL is not set (see .env)}"
DIR="${1:-$HOME/Numera Backups}"
mkdir -p "$DIR"
FILE="$DIR/numera-$(date +%Y%m%d-%H%M).dump"
pg_dump --format=custom --no-owner --file="$FILE" "$DATABASE_URL"
echo "Backup written: $FILE ($(du -h "$FILE" | cut -f1))"
ls -1t "$DIR"/numera-*.dump 2>/dev/null | tail -n +15 | while read -r old; do rm -f -- "$old"; done
