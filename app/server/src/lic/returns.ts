// LIC-06 Conditions and licence returns, LIC-07 inspections and notices, and the items Licences adds to the Compliance
// Calendar (CAL1): renewal due dates, licence returns and replies due to the authority.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, str, todayIst } from '../routes/common.ts';
import { books, edit, numbered, type Db } from './common.ts';
import { licenceList } from './licences.ts';
import { isDate, occurrences, ruleError, r2, addDays } from './core.ts';

const KINDS = ['inspection', 'notice', 'direction', 'show_cause', 'closure'];
export const INSP_NAMES: Record<string, string> = { inspection: 'Inspection', notice: 'Notice', direction: 'Direction', show_cause: 'Show-cause notice', closure: 'Closure order' };

/** Returns and conditions falling due between two dates, each with done or not. */
export async function returnsDue(db: Db, c: string, from: string, to: string) {
  const obs = (await db.query(`select o.id, o.kind, o.title, o.form, o.freq, o.due_rule, o.licence_id, l.title licence, l.site, l.type_code, to_char(coalesce(l.valid_from, l.issued_on, (l.created_at at time zone 'Asia/Kolkata')::date),'YYYY-MM-DD') since from lic_obligation o join lic_licence l on l.id = o.licence_id
    where o.company_id = $1 and o.active and l.status in ('active','applied')`, [c])).rows;
  const done = new Map((await db.query(`select d.obligation_id || '|' || to_char(d.due,'YYYY-MM-DD') k, to_char(d.done_on,'YYYY-MM-DD') done_on, d.ref from lic_obligation_done d join lic_obligation o on o.id = d.obligation_id where o.company_id = $1`, [c])).rows.map((x: any) => [x.k, x]));
  const on = todayIst(); const out: any[] = [];
  for (const o of obs) for (const due of occurrences(o.freq, o.due_rule, from, to)) { if (due < o.since) continue;   /* nothing was due before the licence started */ const d: any = done.get(o.id + '|' + due);
    out.push({ ...o, due, done_on: d?.done_on ?? null, ref: d?.ref ?? null, status: d ? (d.done_on > due ? 'done_late' : 'done') : due < on ? 'overdue' : due <= addDays(on, 7) ? 'due_soon' : 'upcoming' }); }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
}

/** CAL1 items: licence renewals (by the date to start, and expiry), licence returns, replies due to authorities. */
export async function licenceCalendar(db: Db, c: string, from: string, to: string) {
  const items: any[] = [];
  for (const l of await licenceList(db, c)) if (l.valid_to) {
    const start = addDays(l.valid_to, -l.lead_days); const applied = ['applied', 'deemed'].includes(l.state);
    if (start >= from && start <= to) items.push({ key: `LICREN|${l.id}|${l.valid_to}`, date: start, area: 'Licence', title: `Apply to renew: ${l.type_name}`, detail: `${l.title}${l.number ? ' · ' + l.number : ''} · expires ${l.valid_to.split('-').reverse().join('-')}`, go: 'LRN1', auto: true,
      status: applied ? 'done' : undefined, done_on: applied ? l.renewal_applied_on : null, ref: applied ? l.renewal_no : null });
    if (l.valid_to >= from && l.valid_to <= to) items.push({ key: `LICEXP|${l.id}|${l.valid_to}`, date: l.valid_to, area: 'Licence', title: `${l.type_name} expires`, detail: `${l.title}${l.number ? ' · ' + l.number : ''}${l.site ? ' · ' + l.site : ''}`, go: 'LIR1', auto: true,
      status: applied ? 'done' : undefined, done_on: applied ? l.renewal_applied_on : null, ref: applied ? `${l.renewal_no} applied` : null });
  }
  for (const r of await returnsDue(db, c, from, to)) items.push({ key: `LICRET|${r.id}|${r.due}`, date: r.due, area: 'Licence', title: r.title + (r.form ? ` (${r.form})` : ''), detail: `${r.licence}${r.site ? ' · ' + r.site : ''}`, go: 'LIO1', auto: true,
    status: r.done_on ? 'done' : undefined, done_on: r.done_on, ref: r.ref });
  for (const n of (await db.query(`select i.id, i.number, i.kind, i.subject, i.authority, to_char(i.reply_due,'YYYY-MM-DD') due, i.status, to_char(i.replied_on,'YYYY-MM-DD') replied_on from lic_inspection i where i.company_id = $1 and i.reply_due between $2 and $3`, [c, from, to])).rows)
    items.push({ key: `LICINS|${n.id}`, date: n.due, area: 'Licence', title: `Reply to ${INSP_NAMES[n.kind].toLowerCase()} ${n.number}`, detail: `${n.authority ? n.authority + ': ' : ''}${n.subject}`, go: 'LIS1', auto: true,
      status: n.status !== 'open' ? 'done' : undefined, done_on: n.replied_on, ref: n.status !== 'open' ? n.status : null });
  return items;
}

export function registerLicReturns(app: FastifyInstance, db: pg.Pool, licence: (c: string, id: unknown) => Promise<any>) {
  const B = books(app, db);
  const obligation = async (c: string, id: unknown) => { const o = id ? (await db.query(`select * from lic_obligation where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] as any[] }))).rows[0] : null; if (!o) throw new Bad('No return or condition like that', 404); return o; };
  app.get('/api/lic/returns', h(async (req) => { const q: any = req.query || {}; const on = todayIst();
    return returnsDue(db, companyOf(req), isDate(q.from) ? q.from : addDays(on, -90), isDate(q.to) ? q.to : addDays(on, 120)); }));
  const clean = (b: any) => { const title = str(b.title, 160); if (!title) throw new Bad('Say what is to be filed or done');
    const freq = b.freq; const rule = str(b.due_rule, 40); const e = ruleError(freq, rule); if (e) throw new Bad(e);
    return [b.kind === 'condition' ? 'condition' : 'return', title, str(b.form, 40) || null, freq, rule, b.active !== false, str(b.note, 1000) || null]; };
  app.post('/api/lic/obligations', h(async (req) => { edit(req); const c = companyOf(req); const l = await licence(c, req.body?.licence_id); const v = clean(req.body || {});
    const id = (await db.query(`insert into lic_obligation (company_id, licence_id, kind, title, form, freq, due_rule, active, note) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [c, l.id, ...v])).rows[0].id;
    await audit(db, req, 'lic_obligation', id, 'insert', null, { licence: l.title, title: v[1] }); return { id }; }));
  app.put('/api/lic/obligations/:id', h(async (req) => { edit(req); const c = companyOf(req); const o = await obligation(c, req.params.id); const v = clean(req.body || {});
    await db.query(`update lic_obligation set kind=$2, title=$3, form=$4, freq=$5, due_rule=$6, active=$7, note=$8 where id = $1`, [o.id, ...v]);
    await audit(db, req, 'lic_obligation', o.id, 'update', { title: o.title, due_rule: o.due_rule }, { title: v[1], due_rule: v[4] }); return { ok: true }; }));
  app.delete('/api/lic/obligations/:id', h(async (req) => { edit(req); const c = companyOf(req); const o = await obligation(c, req.params.id);
    if ((await db.query(`select 1 from lic_obligation_done where obligation_id = $1`, [o.id])).rowCount) { await db.query(`update lic_obligation set active = false where id = $1`, [o.id]); return { ok: true, kept: 'Filed before: switched off instead of removed' }; }
    await db.query(`delete from lic_obligation where id = $1`, [o.id]); await audit(db, req, 'lic_obligation', o.id, 'delete', { title: o.title }, null); return { ok: true }; }));
  app.post('/api/lic/obligations/:id/done', h(async (req) => { edit(req); const c = companyOf(req); const o = await obligation(c, req.params.id); const b: any = req.body || {};
    if (!isDate(b.due) || !occurrences(o.freq, o.due_rule, b.due, b.due).length) throw new Bad('That is not a due date of this return');
    if (!isDate(b.done_on) || b.done_on > todayIst()) throw new Bad('Give the date it was filed or done (not in the future)');
    await db.query(`insert into lic_obligation_done (obligation_id, due, done_on, ref, done_by) values ($1,$2,$3,$4,$5) on conflict (obligation_id, due) do update set done_on = excluded.done_on, ref = excluded.ref, done_by = excluded.done_by`,
      [o.id, b.due, b.done_on, str(b.ref, 80) || null, req.user?.id ?? null]);
    await audit(db, req, 'lic_obligation', o.id, 'update', null, { due: b.due, done_on: b.done_on, ref: str(b.ref, 80) }); return { ok: true }; }));
  app.delete('/api/lic/obligations/:id/done', h(async (req) => { edit(req); const c = companyOf(req); const o = await obligation(c, req.params.id); const due = (req.query as any)?.due;
    const r = await db.query(`delete from lic_obligation_done where obligation_id = $1 and due = $2`, [o.id, isDate(due) ? due : null]); if (!r.rowCount) throw new Bad('Not marked done', 404);
    await audit(db, req, 'lic_obligation', o.id, 'update', { due, undone: true }, null); return { ok: true }; }));

  // ---------- LIC-07 inspections and notices ----------
  const list = async (c: string) => (await db.query(`select i.id, i.number, i.kind, i.licence_id, l.title licence, l.site, i.authority, i.ref_no, to_char(i.date,'YYYY-MM-DD') date, i.subject, to_char(i.reply_due,'YYYY-MM-DD') reply_due,
      i.status, i.action, to_char(i.replied_on,'YYYY-MM-DD') replied_on, i.penalty::float penalty, i.paid_from_ledger_id, i.voucher_id, v.number voucher, v.status voucher_status, (select count(*)::int from lic_file f where f.inspection_id = i.id) files
    from lic_inspection i left join lic_licence l on l.id = i.licence_id left join voucher v on v.id = i.voucher_id where i.company_id = $1 order by i.status = 'open' desc, i.date desc limit 500`, [c])).rows
    .map((x: any) => ({ ...x, kind_name: INSP_NAMES[x.kind], overdue: x.status === 'open' && x.reply_due && x.reply_due < todayIst() }));
  app.get('/api/lic/inspections', h(async (req) => list(companyOf(req))));
  const cleanI = async (c: string, b: any, cur?: any) => {
    const l = b.licence_id ? await licence(c, b.licence_id) : null;
    if (!isDate(b.date) || b.date > todayIst()) throw new Bad('Give the date (not in the future)'); const subject = str(b.subject, 300); if (!subject) throw new Bad('Say what it is about');
    if (b.reply_due && (!isDate(b.reply_due) || b.reply_due < b.date)) throw new Bad('The reply date is not right');
    const status = ['open', 'replied', 'closed'].includes(b.status) ? b.status : 'open';
    if (status !== 'open' && b.replied_on && (!isDate(b.replied_on) || b.replied_on > todayIst())) throw new Bad('The reply date is not right');
    const pen = b.penalty === '' || b.penalty == null ? 0 : r2(+b.penalty); if (!(pen >= 0)) throw new Bad('Penalty is 0 or more');
    if (cur?.voucher_id && cur.voucher_status !== 'cancelled' && pen !== cur.penalty) throw new Bad('The penalty is in the books: cancel that voucher to change it');
    const from = b.paid_from_ledger_id ? await B.moneyLedger(c, b.paid_from_ledger_id) : null;
    return [l?.id ?? null, KINDS.includes(b.kind) ? b.kind : 'inspection', str(b.authority, 160) || l?.authority || null, str(b.ref_no, 80) || null, b.date, subject, b.reply_due || null, status, str(b.action, 2000) || null,
      status !== 'open' ? (b.replied_on || todayIst()) : null, pen, from];
  };
  app.post('/api/lic/inspections', h(async (req) => { edit(req); const c = companyOf(req); const v = await cleanI(c, req.body || {});
    const r = await numbered(db, c, 'lic_inspection', 'LN/', async n => (await db.query(`insert into lic_inspection (company_id, number, licence_id, kind, authority, ref_no, date, subject, reply_due, status, action, replied_on, penalty, paid_from_ledger_id, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id, number`, [c, n, ...v, req.user?.id ?? null])).rows[0]);
    await audit(db, req, 'lic_inspection', r.id, 'insert', null, { number: r.number, subject: v[5] }); return r; }));
  app.put('/api/lic/inspections/:id', h(async (req) => { edit(req); const c = companyOf(req); const cur = (await list(c)).find(x => x.id === req.params.id); if (!cur) throw new Bad('No inspection or notice like that', 404);
    const v = await cleanI(c, req.body || {}, cur);
    await db.query(`update lic_inspection set licence_id=$2, kind=$3, authority=$4, ref_no=$5, date=$6, subject=$7, reply_due=$8, status=$9, action=$10, replied_on=$11, penalty=$12, paid_from_ledger_id=$13 where id = $1`, [cur.id, ...v]);
    await audit(db, req, 'lic_inspection', cur.id, 'update', { status: cur.status }, { status: v[7] }); return { ok: true }; }));
  app.post('/api/lic/inspections/:id/post', h(async (req) => { edit(req); const c = companyOf(req); const x = (await list(c)).find(i => i.id === req.params.id); if (!x) throw new Bad('No inspection or notice like that', 404);
    if (x.voucher_id && x.voucher_status !== 'cancelled') throw new Bad('The penalty is already in the books'); if (!(x.penalty > 0)) throw new Bad('Enter the penalty first'); if (!x.paid_from_ledger_id) throw new Bad('Choose the cash or bank account it was paid from');
    const date = isDate(req.body?.date) ? req.body.date : todayIst(); if (date > todayIst()) throw new Bad('The date cannot be in the future');
    const v = await B.pay(req, c, { date, narration: `Penalty: ${x.kind_name} ${x.number}${x.ref_no ? ' (' + x.ref_no + ')' : ''} ${x.subject}`.slice(0, 200), from: x.paid_from_ledger_id, lines: [{ ledger_id: await B.penaltyLedger(c), amount: x.penalty }] });
    await db.query(`update lic_inspection set voucher_id = $2 where id = $1`, [x.id, v.id]);
    await audit(db, req, 'lic_inspection', x.id, 'post', null, { voucher: v.number, penalty: x.penalty }); return v; }));
}
