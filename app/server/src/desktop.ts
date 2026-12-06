// EDN-03 Desktop edition: Numera with its own PostgreSQL inside the app, data kept on this computer.
// startDesktop() is called by the desktop shell (desktop/main.cjs, Electron) and by `npm run desktop` for trying it out.
// On first start it creates the data folder, a database password and session secret (config.json, only on this computer),
// a private PostgreSQL 16 cluster, applies the migrations (no demo data), and serves the app on 127.0.0.1
// (or on the office network in server mode, EDN-04). Every later start applies any new migrations: updating = installing
// the new version over the old one.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import type { DeskConfig, DesktopCtx } from './routes/desktop.ts';

export function defaultDataDir() {
  if (process.env.NUMERA_DATA) return process.env.NUMERA_DATA;
  if (process.platform === 'win32') return join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'Numera');
  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Application Support', 'Numera');
  return join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'numera');
}

const freePort = (want: number, host: string) => new Promise<number>((ok) => {
  const s = createServer(); s.once('error', () => ok(freePort(want + 1, host))); s.listen(want, host, () => s.close(() => ok(want)));
});

function loadConfig(dir: string): DeskConfig {
  const f = join(dir, 'config.json');
  const base: DeskConfig = { db_password: randomBytes(24).toString('base64url'), session_secret: randomBytes(32).toString('base64url'), pg_port: 54320, app_port: 4320, mode: 'local', anthropic_api_key: '',
    sync: { on: false, url: '', key: '', company_id: null, every_hours: 6, last_at: null, last_marker: null, last_error: null, last_size: null } };
  if (!existsSync(f)) return base;
  const c = JSON.parse(readFileSync(f, 'utf8')); return { ...base, ...c, sync: { ...base.sync, ...(c.sync || {}) } };
}
function saveConfig(dir: string, c: DeskConfig) {
  const f = join(dir, 'config.json'); writeFileSync(f + '.tmp', JSON.stringify(c, null, 1), { mode: 0o600 }); renameSync(f + '.tmp', f);
}

export async function startDesktop(o: { dataDir?: string; root?: string; version?: string; log?: (s: string) => void } = {}) {
  const dir = o.dataDir || defaultDataDir(); mkdirSync(dir, { recursive: true });
  const logFile = join(dir, 'numera.log'); const log = (s: string) => { appendFileSync(logFile, `${new Date().toISOString()} ${s}\n`); o.log?.(s); };
  if (o.root) process.env.NUMERA_ROOT = o.root;
  const config = loadConfig(dir); saveConfig(dir, config);
  const host = config.mode === 'server' ? '0.0.0.0' : '127.0.0.1';

  // The database: a private PostgreSQL 16 cluster in <data>/db, listening on this computer only.
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  config.pg_port = await freePort(config.pg_port, '127.0.0.1');
  const pgDir = join(dir, 'db'); const fresh = !existsSync(join(pgDir, 'PG_VERSION'));
  const pg = new EmbeddedPostgres({ databaseDir: pgDir, port: config.pg_port, user: 'numera', password: config.db_password, persistent: true, authMethod: 'scram-sha-256',
    initdbFlags: ['--encoding=UTF8', '--locale=C'], postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'timezone=Asia/Kolkata'],
    onLog: (m: string) => appendFileSync(join(dir, 'postgres.log'), m.endsWith('\n') ? m : m + '\n'), onError: (m: unknown) => log('postgres: ' + String(m)) });
  if (fresh) { log('creating the database (first start)'); await pg.initialise(); }
  await pg.start();
  if (fresh) await pg.createDatabase('numera');
  const url = `postgres://numera:${encodeURIComponent(config.db_password)}@127.0.0.1:${config.pg_port}/numera`;
  process.env.DATABASE_URL = url; process.env.SESSION_SECRET = config.session_secret;
  if (config.anthropic_api_key) process.env.ANTHROPIC_API_KEY = config.anthropic_api_key;

  const root = process.env.NUMERA_ROOT || join(import.meta.dirname, '..', '..');
  const { migrate } = await import('../../db/migrator.ts');
  const m = await migrate(url, { dir: join(root, 'db'), demo: false, log });
  if (m.applied) log(`database updated: ${m.applied} changes applied`);

  const { buildApp } = await import('./app.ts');
  let port = await freePort(config.app_port, host); config.app_port = port; saveConfig(dir, config);
  const ctx: DesktopCtx = { dataDir: dir, config, save: () => saveConfig(dir, config), version: o.version || process.env.npm_package_version || 'dev', port: () => port };
  const { app } = buildApp({ logger: { level: 'warn', file: logFile }, scheduler: true, desktop: ctx });
  await app.listen({ port, host });
  log(`Numera desktop running at http://127.0.0.1:${port} (${config.mode === 'server' ? 'office server' : 'this computer only'}), data in ${dir}`);
  const stop = async () => { await app.close().catch(() => {}); await pg.stop().catch(() => {}); log('stopped'); };
  return { url: `http://127.0.0.1:${port}`, dataDir: dir, mode: config.mode, stop };
}

// `npm run desktop`: try the desktop edition from the source folder.
if (process.argv[1] && /desktop\.ts$/.test(process.argv[1])) {
  const d = await startDesktop({ log: s => console.log(s) });
  console.log(`Open ${d.url}`);
  const bye = () => d.stop().then(() => process.exit(0)); process.on('SIGINT', bye); process.on('SIGTERM', bye);
}
