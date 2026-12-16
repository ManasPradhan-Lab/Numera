#!/bin/bash
# One time: prepare a fresh Oracle Cloud Ubuntu 24.04 server for Numera (Docker, Postgres 17, Caddy HTTPS), then deploy.
# Same layout as Nivi's Oracle server. Run on the Mac from ~/Numera-local/app:
#   deploy/oracle/setup.sh [ssh-key-file]        (IP and DOMAIN come from config.env.oracle)
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -f config.env.oracle ] || { echo "Make config.env.oracle first (copy deploy/oracle/numera-oracle.env.example)"; exit 1; }
get() { grep -E "^$1=" config.env.oracle | tail -1 | cut -d= -f2- | tr -d "\"'"; }
IP=$(get IP); DOMAIN=$(get DOMAIN); KEY="${1:-$HOME/.ssh/oracle-numera.key}"
[ -n "$IP" ] && [ -n "$DOMAIN" ] || { echo "Set IP and DOMAIN in config.env.oracle"; exit 1; }
chmod 600 "$KEY"
SSH="ssh -i $KEY -o StrictHostKeyChecking=accept-new ubuntu@$IP"

echo "1/3 Docker, firewall 80/443, swap, automatic security updates"
$SSH 'bash -s' <<'REMOTE'
set -e
if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com | sudo sh; fi
sudo usermod -aG docker ubuntu || true
# Oracle's Ubuntu image blocks everything but SSH in iptables: allow web traffic
for p in 80 443; do sudo iptables -C INPUT -p tcp --dport $p -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 5 -p tcp --dport $p -j ACCEPT; done
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent unattended-upgrades >/dev/null 2>&1 || true
sudo netfilter-persistent save >/dev/null 2>&1 || true
sudo mkdir -p /opt/numera/src /opt/numera/backups && sudo chown -R ubuntu:ubuntu /opt/numera
if [ ! -f /swapfile ]; then sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile && echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null; fi
# Database password made once, on the server only
cd /opt/numera && [ -f db.env ] || { umask 077; printf "POSTGRES_DB=numera\nPOSTGRES_USER=numera\nPOSTGRES_PASSWORD=%s\n" "$(head -c 200 /dev/urandom | tr -dc A-Za-z0-9 | head -c 32)" > db.env; }
# Server keeps 7 nightly dumps (02:00 IST = 20:30 UTC)
cat > /opt/numera/backup.sh <<'B'
#!/bin/bash
set -euo pipefail
cd /opt/numera
F=backups/numera-$(date +%F).dump
sudo docker compose exec -T db pg_dump -Fc -U numera numera > "$F.part" && [ -s "$F.part" ] && mv "$F.part" "$F"
ls -1t backups/numera-*.dump | tail -n +8 | xargs -r rm -f
B
chmod 700 /opt/numera/backup.sh
( crontab -l 2>/dev/null | grep -v /opt/numera/backup.sh; echo "30 20 * * * /opt/numera/backup.sh >> /opt/numera/backups/backup.log 2>&1" ) | crontab -
REMOTE

echo "2/3 Caddy and compose for $DOMAIN"
$SSH "cat > /opt/numera/Caddyfile" <<CADDY
$DOMAIN {
	encode gzip
	reverse_proxy numera:4310
}
CADDY
$SSH "cat > /opt/numera/compose.yaml" <<'COMPOSE'
services:
  db:
    image: pgvector/pgvector:pg17   # PostgreSQL 17 + pgvector (Ask Numera search by meaning)
    env_file: ./db.env
    restart: always
    command: ["postgres", "-c", "shared_buffers=512MB", "-c", "max_connections=60", "-c", "max_locks_per_transaction=1024", "-c", "timezone=Asia/Kolkata"]
    volumes:
      - numera-pg:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U numera -d numera"]
      interval: 10s
      timeout: 5s
      retries: 10
  numera:
    build: ./src
    env_file: ./numera.env
    restart: always
    expose: ["4310"]
    depends_on:
      db:
        condition: service_healthy
  caddy:
    image: caddy:2
    restart: always
    ports: ["80:80", "443:443"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
volumes:
  numera-pg:
  caddy_data:
  caddy_config:
COMPOSE
# Put the server's database password into the Mac's config.env.oracle (git-ignored), never anywhere else
PW=$($SSH "grep ^POSTGRES_PASSWORD= /opt/numera/db.env | cut -d= -f2-")
sed -i '' -E "s#^DATABASE_URL=.*#DATABASE_URL=postgresql://numera:$PW@db:5432/numera?sslmode=disable#" config.env.oracle 2>/dev/null \
  || sed -i -E "s#^DATABASE_URL=.*#DATABASE_URL=postgresql://numera:$PW@db:5432/numera?sslmode=disable#" config.env.oracle
grep -Eq '^SESSION_SECRET=.+' config.env.oracle || { S=$(head -c 300 /dev/urandom | LC_ALL=C tr -dc A-Za-z0-9 | head -c 48); sed -i '' -E "s#^SESSION_SECRET=.*#SESSION_SECRET=$S#" config.env.oracle 2>/dev/null || sed -i -E "s#^SESSION_SECRET=.*#SESSION_SECRET=$S#" config.env.oracle; }
echo "3/3 Deploying Numera"
exec deploy/oracle/deploy.sh "$KEY"
