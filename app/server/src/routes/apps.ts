// APP-01 One link per app: /app/<key>/ serves the same screens with that app's name, icon and manifest, so each one
// installs on a phone or computer as its own app. The list of apps is shared/apps.ts. Open (no sign-in): pages and icons only.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { APPS, appByKey, type AppDef } from '../../../shared/apps.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** The app's icon: the Numera cell mark on the app's colour, with the app's first letter in the corner. */
export function appIconSvg(a: AppDef): string {
  const cell = (x: number, y: number, fill: string, op = 1) => `<rect x="${x}" y="${y}" width="17" height="17" rx="4" fill="${fill}"${op < 1 ? ` opacity="${op}"` : ''}/>`;
  const W = '#fff', A = '#FFD166';
  const g = [[W, .2, .2, W], [W, A, .2, W], [W, .2, A, W], [W, .2, .2, W]]
    .flatMap((row, r) => row.map((v, c) => typeof v === 'number' ? cell(c * 21, r * 21, W, v) : cell(c * 21, r * 21, v))).join('');
  const letter = a.key === 'erp' ? '' : `<circle cx="96" cy="96" r="20" fill="#fff"/><text x="96" y="103" font-family="Arial,Helvetica,sans-serif" font-size="22" font-weight="700" text-anchor="middle" fill="${a.color}">${esc(a.short[0].toUpperCase())}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${a.color}"/><g transform="translate(16 14) scale(.92)">${g}</g>${letter}</svg>`;
}

export function appManifest(a: AppDef) {
  const base = `/app/${a.key}/`;
  return {
    id: base, name: a.name, short_name: a.short, description: a.what,
    start_url: base, scope: base, display: 'standalone', display_override: ['standalone', 'minimal-ui'],
    ...(a.kind === 'phone' ? { orientation: 'portrait' } : {}),
    background_color: a.color, theme_color: a.color, categories: ['business', 'finance', 'productivity'],
    icons: [
      { src: `/apps/${a.key}-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `/apps/${a.key}-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `/apps/${a.key}-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: `${base}icon.svg`, sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}

/** The built page with this app's name, colour, icons and manifest. */
export function appPage(html: string, a: AppDef) {
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(a.name)}</title>`)
    .replace(/<meta name="theme-color" content="[^"]*">/, `<meta name="theme-color" content="${a.color}">`)
    .replace(/<link rel="manifest" href="[^"]*">/, `<link rel="manifest" href="/app/${a.key}/manifest.webmanifest">`)
    .replace(/<link rel="icon" href="[^"]*" type="image\/svg\+xml">/, `<link rel="icon" href="/app/${a.key}/icon.svg" type="image/svg+xml">`)
    .replace(/<link rel="apple-touch-icon" href="[^"]*">/, `<link rel="apple-touch-icon" href="/apps/${a.key}-180.png">`)
    .replace(/<meta name="apple-mobile-web-app-title" content="[^"]*">/, `<meta name="apple-mobile-web-app-title" content="${esc(a.short)}">`);
}

export function registerApps(app: FastifyInstance, root: string) {
  const file = join(root, 'web/dist/index.html');
  let cached: string | null = null;
  const page = () => { if (cached && process.env.NODE_ENV === 'production') return cached; cached = existsSync(file) ? readFileSync(file, 'utf8') : null; return cached; };
  app.get('/app/:key', async (req, reply) => {
    const a = appByKey((req.params as any).key); if (!a) return reply.code(404).send('No such app');
    return reply.redirect(`/app/${a.key}/`);   // the trailing / keeps every screen inside the installed app's scope
  });
  app.get('/app/:key/', async (req, reply) => {
    const a = appByKey((req.params as any).key); if (!a) return reply.code(404).send('No such app');
    const h = page(); if (!h) return reply.code(503).send('The screens are not built yet: run npm run build');
    return reply.header('cache-control', 'no-cache').type('text/html').send(appPage(h, a));
  });
  app.get('/app/:key/manifest.webmanifest', async (req, reply) => {
    const a = appByKey((req.params as any).key); if (!a) return reply.code(404).send('No such app');
    return reply.header('cache-control', 'no-cache').type('application/manifest+json').send(JSON.stringify(appManifest(a), null, 1));
  });
  app.get('/app/:key/icon.svg', async (req, reply) => {
    const a = appByKey((req.params as any).key); if (!a) return reply.code(404).send('No such app');
    return reply.header('cache-control', 'max-age=86400').type('image/svg+xml').send(appIconSvg(a));
  });
}
