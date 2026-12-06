// Screens build. `vite` (dev, port 5310, API proxied to 4310), `vite build` -> web/dist (served by the API),
// `vite build --mode snapshot` -> one self-contained HTML file for the published progress page.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  root: 'web',
  plugins: [react(), ...(mode === 'snapshot' ? [viteSingleFile()] : [])],
  server: { port: 5310, proxy: { '/api': 'http://127.0.0.1:4310' } },
  build: { outDir: mode === 'snapshot' ? '../progress/out/snapshot' : 'dist', emptyOutDir: true },
}));
