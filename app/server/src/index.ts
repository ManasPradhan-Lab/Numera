import { buildApp } from './app.ts';
const { app } = buildApp({ logger: true, scheduler: true });
// Local: API_PORT on 127.0.0.1. Cloud hosts (Render etc.) set PORT: listen on all interfaces then.
const port = +(process.env.PORT || process.env.API_PORT || 4310);
const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
await app.listen({ port, host });
console.log(`Numera running at http://localhost:${port}  (progress: http://localhost:${port}/#/progress)`);
