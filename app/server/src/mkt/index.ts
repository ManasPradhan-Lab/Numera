// Marketing module (MKT-xx): one entry point, so the module can be registered (or left out) with one line.
// Signed-in routes live under /api/mkt (switched off with the module by the console gate); no-login routes under
// /api/mkt-pub check moduleOn themselves. Form posts (one-click unsubscribe, Twilio reports) are parsed in this scope only.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerMktAudience } from './audience.ts';
import { registerMktTemplates } from './templates.ts';
import { registerMktProviders } from './providers.ts';
import { registerMktPublic } from './public.ts';

export const MKT_OPEN = ['/api/mkt-pub/unsub/:token', '/api/mkt-pub/hook/:token'];

export function registerMarketing(app: FastifyInstance, db: pg.Pool, _opts: { scheduler?: boolean } = {}) {
  app.register(async (s) => {
    s.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string', bodyLimit: 1 << 20 }, (_req, body, done) => {
      try { done(null, Object.fromEntries(new URLSearchParams(String(body)))); } catch (e: any) { done(e, undefined); } });
    registerMktAudience(s, db); registerMktTemplates(s, db); registerMktProviders(s, db); registerMktPublic(s, db);
  });
}
