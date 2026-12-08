// npm run apps:icons   draws each app's PNG icons (180, 192, 512) into web/public/apps/ from shared/apps.ts.
// Run it after adding an app or changing its colour. Uses the browser Playwright brings.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { APPS } from '../shared/apps.ts';
import { appIconSvg } from '../server/src/routes/apps.ts';

// Playwright is not a dependency of the app: use one installed globally (NODE_PATH=$(npm root -g)) or in the folder.
const { chromium } = createRequire(import.meta.url)('playwright');
const out = join(import.meta.dirname, '..', 'web/public/apps'); mkdirSync(out, { recursive: true });
const b = await chromium.launch(); const p = await b.newPage();
for (const a of APPS) for (const n of [180, 192, 512]) {
  await p.setViewportSize({ width: n, height: n });
  await p.setContent(`<html><body style="margin:0">${appIconSvg(a).replace('<svg ', `<svg width="${n}" height="${n}" `)}</body></html>`);
  await p.screenshot({ path: join(out, `${a.key}-${n}.png`) });
}
await b.close(); console.log(`icons for ${APPS.length} apps in web/public/apps/`);
