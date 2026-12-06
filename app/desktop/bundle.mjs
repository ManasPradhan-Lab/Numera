// Bundles the Numera server (TypeScript) into one file the desktop app loads. The database engine (embedded-postgres)
// stays outside the bundle: it carries the PostgreSQL programs for each platform.
import { build } from 'esbuild';
await build({
  entryPoints: ['../server/src/desktop.ts'], outfile: 'app/server.mjs', bundle: true, platform: 'node', format: 'esm', target: 'node22',
  external: ['embedded-postgres', 'pg-native'], sourcemap: false, legalComments: 'none', logLevel: 'warning',
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
console.log('bundled app/server.mjs');
