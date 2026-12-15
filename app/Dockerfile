# Numera server image for the Oracle Cloud server (deploy/oracle). Node 22 LTS, builds the screens once,
# (Node bundles its own time-zone data and CA certificates, so no OS packages are needed.)
# then on every start applies new migrations and runs the API + screens on :4310 (Caddy in front does HTTPS).
FROM node:22-bookworm-slim
ENV TZ=Asia/Kolkata PORT=4310 HOST=0.0.0.0 NODE_OPTIONS=--max-old-space-size=1536
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx vite build && chown -R node:node /app
USER node
EXPOSE 4310
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=5 CMD node -e "fetch('http://127.0.0.1:4310/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "npx tsx db/migrate.ts && exec npx tsx server/src/index.ts"]
