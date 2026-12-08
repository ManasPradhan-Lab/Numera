// HDK-06 Customer satisfaction ratings and helpdesk reports.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { signedIn } from './session.ts';
import { slaFigures, ageBucket, median } from '../server/src/helpdesk/reports.ts';

let S: Awaited<ReturnType<typeof signedIn>>;
const ok = (r: any) => { assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const P = async (m: string, u: string, p?: any) => { const r = await S.app.inject({ method: m as any, url: u, payload: p }); return { status: r.statusCode, body: JSON.parse(r.body || 'null') }; };
const tokOf = (u: string) => u.replace('#/rate/', '');

before(async () => { S = await signedIn('owner', 'pvt_ltd', '2026-04-01');
  ok(await S.call('PUT', '/api/hd/settings', { always_open: true, hours: {}, auto_close_days: 0, prefix: 'CS/' })); });
after(async () => { await S.done(); });

test('hdk06.calc: SLA met %, working-time averages and medians, CSAT %, ageing buckets', () => {
  const cal = { hours: {}, holidays: new Set<string>(), always: true };
  const t0 = '2026-12-01T04:00:00Z', at = (m: number) => new Date(Date.parse(t0) + m * 60000).toISOString();
  const f = slaFigures([
    { created_at: t0, first_response_at: at(20), first_due_at: at(30), resolved_at: at(200), resolve_due_at: at(240), csat: 5 },
    { created_at: t0, first_response_at: at(50), first_due_at: at(30), first_breached: true, resolved_at: at(300), resolve_due_at: at(240), resolve_breached: true, paused_minutes: 40, csat: 2 },
    { created_at: t0, first_due_at: at(30), first_breached: true, resolve_due_at: at(240) },          // never answered: a miss, no time
    { created_at: t0, first_response_at: at(10), first_due_at: at(30), csat: 4 },
  ], cal);
  assert.equal(f.tickets, 4); assert.equal(f.fr_met_pct, 50); assert.equal(f.res_met_pct, 50);
  assert.equal(f.fr_avg, Math.round((20 + 50 + 10) / 3)); assert.equal(f.fr_median, 20);
  assert.equal(f.res_avg, Math.round((200 + 260) / 2)); assert.equal(f.res_median, 230);
  assert.equal(f.csat_n, 3); assert.equal(f.csat_avg, 3.7); assert.equal(f.csat_pct, 66.7);
  assert.equal(slaFigures([], cal).fr_met_pct, null); assert.equal(median([3, 1, 2]), 2);
  assert.deepEqual([0.2, 1, 2.9, 5, 13, 40].map(ageBucket), [0, 1, 1, 2, 3, 4]);
});

test('hdk06.flow: rating link on resolve, 1-5 with comment, low rating flagged; contact link rating; switch off; reports', async () => {
  const a = ok(await S.call('POST', '/api/hd/tickets', { subject: 'Invoice total wrong', priority: 'high', channel: 'email', contact_name: 'Asha', contact_email: 'asha@x.in', category: 'Billing' }));
  const b = ok(await S.call('POST', '/api/hd/tickets', { subject: 'Cannot log in', priority: 'urgent', channel: 'phone', contact_name: 'Ravi', contact_phone: '9000000077' }));
  ok(await S.call('POST', '/api/hd/tickets', { subject: 'Still open one', priority: 'low' }));
  assert.equal((await S.call('POST', `/api/hd/tickets/${a.id}/rating-link`)).status, 409);                     // not resolved yet
  ok(await S.call('POST', `/api/hd/tickets/${a.id}/reply`, { body: 'Corrected, please check.' }));
  ok(await S.call('POST', `/api/hd/tickets/${a.id}/status`, { status: 'resolved' }));
  const link = ok(await S.call('POST', `/api/hd/tickets/${a.id}/rating-link`)).url; assert.match(link, /^#\/rate\//);
  const r = ok(await P('GET', `/api/hd-portal/rate/${tokOf(link)}`)); assert.equal(r.number, a.number); assert.equal(r.score, null);
  assert.equal((await P('POST', `/api/hd-portal/rate/${tokOf(link)}`, { score: 9 })).status, 400);
  ok(await P('POST', `/api/hd-portal/rate/${tokOf(link)}`, { score: 2, comment: 'Took two calls' }));
  ok(await P('POST', `/api/hd-portal/rate/${tokOf(link)}`, { score: 4, comment: 'Fixed in the end' }));   // can change it
  const d = ok(await S.call('GET', `/api/hd/tickets/${a.id}`)); assert.equal(d.csat, 4); assert.equal(d.csat_comment, 'Fixed in the end');
  assert.ok(d.messages.some((m: any) => /rated this 2\/5 \(unhappy: follow up\): "Took two calls"/.test(m.body)));
  assert.equal((await P('GET', '/api/hd-portal/rate/not-a-real-token-at-all-xxxxxxxxxxxx')).status, 404);
  // a new link makes the old one stop working
  const link2 = ok(await S.call('POST', `/api/hd/tickets/${a.id}/rating-link`)).url; assert.equal((await P('GET', `/api/hd-portal/rate/${tokOf(link)}`)).status, 404); assert.equal(ok(await P('GET', `/api/hd-portal/rate/${tokOf(link2)}`)).score, 4);
  // rating from the contact's own page
  const cl = ok(await S.call('POST', '/api/hd/contact-links', { name: 'Ravi', phone: '9000000077' }));
  assert.equal((await P('POST', `/api/hd-portal/me/${cl.token}/tickets/${b.id}/rate`, { score: 5 })).status, 409);   // still open
  ok(await P('POST', `/api/hd-portal/me/${cl.token}/tickets/${b.id}/solved`));
  ok(await P('POST', `/api/hd-portal/me/${cl.token}/tickets/${b.id}/rate`, { score: 5, comment: 'Quick' }));
  assert.equal(ok(await P('GET', `/api/hd-portal/me/${cl.token}/tickets/${b.id}`)).rating, 5);
  // switched off: no link
  ok(await S.call('PUT', '/api/hd/portal', { portal_on: true, email_replies: false, csat_on: false, site_url: 'https://numera.example.in/' }));
  const p = ok(await S.call('GET', '/api/hd/portal')); assert.equal(p.csat_on, false); assert.equal(p.site_url, 'https://numera.example.in/');
  assert.equal((await S.call('POST', `/api/hd/tickets/${a.id}/rating-link`)).status, 409);
  ok(await S.call('PUT', '/api/hd/portal', { portal_on: true, email_replies: false, csat_on: true }));
  assert.equal(ok(await S.call('GET', '/api/hd/portal')).site_url, 'https://numera.example.in/');               // kept when not sent
  // reports
  const rep = ok(await S.call('GET', '/api/hd/reports'));
  assert.equal(rep.totals.tickets, 3); assert.equal(rep.totals.resolved, 2); assert.equal(rep.totals.open, 1); assert.equal(rep.totals.csat_n, 2); assert.equal(rep.totals.csat_avg, 4.5); assert.equal(rep.totals.csat_pct, 100);
  assert.equal(rep.days.length, 30); assert.equal(rep.days.reduce((s: number, x: any) => s + x.created, 0), 3);
  assert.deepEqual(rep.channels.map((c: any) => c.name).sort(), ['email', 'manual', 'phone'].filter(x => rep.channels.some((c: any) => c.name === x)).sort());
  assert.equal(rep.categories.find((c: any) => c.name === 'Billing').tickets, 1);
  assert.equal(rep.ageing[0].total, 1); assert.equal(rep.ageing[0].low, 1);
  assert.deepEqual(rep.csat.dist.map((x: any) => x.n), [0, 0, 0, 1, 1]); assert.equal(rep.csat.comments[0].csat, 4);
  assert.equal((await S.call('GET', '/api/hd/reports?from=2026-12-09&to=2026-12-01')).status, 400);
});
