import { buildApp } from './app.ts';
const { app } = buildApp({ logger: true, scheduler: true });
const port = +(process.env.API_PORT || 4310);
await app.listen({ port, host: '127.0.0.1' });
console.log(`Numera running at http://localhost:${port}  (progress: http://localhost:${port}/#/progress)`);
