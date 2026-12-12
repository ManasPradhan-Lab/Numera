// Screens build. `vite` (dev, port 5310, API proxied to 4310), `vite build` -> web/dist (served by the API),
// `vite build --mode snapshot` -> one self-contained HTML file for the published progress page,
// `vite build --mode pages` -> pages/dist, the online demo for GitHub Pages (no server; see scripts/pages.mjs).
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Online demo: paths relative to the page (the site lives under /Numera/), and demo-shim.js answers /api calls first.
const pagesHtml: Plugin = {
  name: 'numera-pages-html',
  transformIndexHtml: html => html.replace(/(href|src)="\/(?!\/)/g, '$1="./')
    .replace('<head>', '<head><script src="./demo-shim.js"></script>')
    .replace('<title>Numera</title>', '<title>Numera · online demo</title>'),
};

export default defineConfig(({ mode }) => ({
  root: 'web',
  base: mode === 'pages' ? './' : '/',
  plugins: [react(), ...(mode === 'snapshot' ? [viteSingleFile()] : []), ...(mode === 'pages' ? [pagesHtml] : [])],
  server: { port: 5310, proxy: { '/api': 'http://127.0.0.1:4310' } },
  build: { outDir: mode === 'snapshot' ? '../progress/out/snapshot' : mode === 'pages' ? '../pages/dist' : 'dist', emptyOutDir: true },
}));
