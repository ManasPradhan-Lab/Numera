#!/bin/bash
# "Push to cloud": send the Mac's current Numera code to the Oracle server, rebuild, migrate, restart (3-5 minutes).
#   deploy/oracle/deploy.sh [ssh-key-file]        Run on the Mac from ~/Numera-local/app.
# Secrets go only into /opt/numera/numera.env (mode 600) on the server.
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -f config.env.oracle ] || { echo "Make config.env.oracle first"; exit 1; }
get() { grep -E "^$1=" config.env.oracle | tail -1 | cut -d= -f2- | tr -d "\"'"; }
IP=$(get IP); DOMAIN=$(get DOMAIN); KEY="${1:-$HOME/.ssh/oracle-numera.key}"
SSH="ssh -i $KEY -o StrictHostKeyChecking=accept-new ubuntu@$IP"
{
  grep -vE '^(#|IP=|DOMAIN=|DEMO_PASSWORD=|$)' config.env.oracle
  grep -qE '^DEMO_USERS=' config.env.oracle || echo "DEMO_USERS=off"
  echo "NODE_ENV=production"; echo "TZ=Asia/Kolkata"; echo "PORT=4310"; echo "HOST=0.0.0.0"
} | $SSH "umask 077; cat > /opt/numera/numera.env"
REV=$(git rev-parse --short HEAD 2>/dev/null || echo "?")
COPYFILE_DISABLE=1 tar czf - --exclude="._*" --exclude=.DS_Store --exclude=node_modules --exclude=web/dist --exclude=pages/dist --exclude=progress/out --exclude=desktop \
  --exclude='.env' --exclude='config.env*' --exclude='*.log' --exclude='*.dump' --exclude=scratch . \
  | $SSH "rm -rf /opt/numera/src.new && mkdir -p /opt/numera/src.new && tar xzf - -C /opt/numera/src.new && rm -rf /opt/numera/src.old && { [ -d /opt/numera/src ] && mv /opt/numera/src /opt/numera/src.old || true; } && mv /opt/numera/src.new /opt/numera/src"
# PostgreSQL 17 with pgvector for Ask Numera (same data folder format as postgres:17; done once, harmless after)
$SSH "cd /opt/numera && sed -i -E 's#^( +image: )postgres:17\$#\\1pgvector/pgvector:pg17#' compose.yaml"
$SSH "cd /opt/numera && sudo docker compose up -d --build --remove-orphans && sudo docker image prune -f >/dev/null"
echo "Waiting for Numera to answer..."
for i in $(seq 1 40); do
  if curl -fsS -o /dev/null "https://$DOMAIN/" 2>/dev/null; then echo "DONE: $REV is live at https://$DOMAIN"; exit 0; fi
  sleep 6
done
echo "Numera did not answer at https://$DOMAIN. Last log lines:"
$SSH "cd /opt/numera && sudo docker compose logs --tail 60 numera"
exit 1
