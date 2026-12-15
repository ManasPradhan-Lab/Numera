#!/bin/bash
# Nightly copy of the ONLINE Numera database to the Mac:
# Smart Accounting/Numera backups/online/numera-online-YYYY-MM-DD.dump, newest 30 kept.
#   deploy/oracle/pull-backup.sh      (launchd com.numera.cloudbackup runs it at 02:45, see setup-mac-backup.sh)
set -euo pipefail
cd "$(dirname "$0")/../.."
get() { grep -E "^$1=" config.env.oracle | tail -1 | cut -d= -f2- | tr -d "\"'"; }
IP=$(get IP); KEY="${ORACLE_KEY:-$HOME/.ssh/oracle-numera.key}"; [ -f "$KEY" ] || KEY="$HOME/Projects/numera-cloud/oracle-numera.key"
OUT="$HOME/Library/Mobile Documents/com~apple~CloudDocs/Work/Smart Accounting/Numera backups/online"; mkdir -p "$OUT"
F="$OUT/numera-online-$(date +%F).dump"; TMP="$F.part"
ssh -i "$KEY" -o BatchMode=yes -o ConnectTimeout=20 ubuntu@"$IP" \
  "cd /opt/numera && sudo docker compose exec -T db pg_dump -Fc -U numera numera" > "$TMP"
[ -s "$TMP" ] || { rm -f "$TMP"; echo "$(date '+%F %T') empty dump"; exit 1; }
mv "$TMP" "$F"
ls -1t "$OUT"/numera-online-*.dump 2>/dev/null | tail -n +31 | while read -r old; do rm -f "$old"; done
echo "$(date '+%F %T') ok $(basename "$F") $(wc -c < "$F" | tr -d ' ') bytes"
