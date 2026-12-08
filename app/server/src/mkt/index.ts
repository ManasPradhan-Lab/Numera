// Marketing module (MKT-xx): one entry point, so the module can be registered (or left out) with one line.
// Signed-in routes live under /api/mkt (switched off with the module by the console gate); no-login routes under
// /api/mkt-pub check moduleOn themselves. Form posts (one-click unsubscribe, Twilio reports) are parsed in this scope only.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { registerMktAudience } from './audience.ts';
import { registerMktTemplates } from './templates.ts';
import { registerMktProviders } from './providers.ts';
import { registerMktPublic } from './public.ts';
import { decideWinners, registerMktCampaigns, tickCampaigns } from './campaigns.ts';
import { checkTriggers, registerMktJourneys, runJourneys } from './journeys.ts';
import { runQueue } from './sender.ts';
import { registerMktSurveys } from './surveys.ts';
import { registerMktForms } from './forms.ts';
import { registerMktDashboard } from './dashboard.ts';

export const MKT_OPEN = ['/api/mkt-pub/unsub/:token', '/api/mkt-pub/hook/:token', '/api/mkt-pub/o/:token', '/api/mkt-pub/c/:token/:n', '/api/mkt-pub/survey/:token', '/api/mkt-pub/form/:token', '/api/mkt-pub/confirm/:token'];

/** One pass of the background work: scheduled campaigns, journey triggers and steps, A/B winners, then the send queue. */
export async function runMktJobs(db: pg.Pool, opts: { company?: string } = {}) {
  const t = await tickCampaigns(db);
  const started = await checkTriggers(db, opts.company);
  const moved = await runJourneys(db, opts.company);
  const winners = await decideWinners(db);
  const q = await runQueue(db, { company: opts.company });
  const t2 = await tickCampaigns(db);
  return { campaigns_started: t.started, campaigns_done: t.done + t2.done, journeys_started: started, journey_steps: moved, ab_winners: winners, ...q };
}

export function registerMarketing(app: FastifyInstance, db: pg.Pool, opts: { scheduler?: boolean } = {}) {
  app.register(async (s) => {
    s.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string', bodyLimit: 1 << 20 }, (_req, body, done) => {
      try { done(null, Object.fromEntries(new URLSearchParams(String(body)))); } catch (e: any) { done(e, undefined); } });
    registerMktAudience(s, db); registerMktTemplates(s, db); registerMktProviders(s, db); registerMktPublic(s, db);
    registerMktCampaigns(s, db); registerMktJourneys(s, db); registerMktSurveys(s, db); registerMktForms(s, db); registerMktDashboard(s, db);
  });
  if (opts.scheduler) {
    let busy = false;
    const tick = async () => { if (busy) return; busy = true; try { await runMktJobs(db); } catch (e) { app.log.error(e); } finally { busy = false; } };
    const t = setInterval(tick, 60_000); t.unref(); app.addHook('onClose', async () => clearInterval(t));
  }
}
