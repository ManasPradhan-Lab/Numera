// VMS-09 Supplier performance. A scorecard per supplier over a period, worked out from Numera's own records:
//  - on time: goods receipts (GRN) on or before the PO's delivery date;
//  - in full: PO lines due in the period received in full by their delivery date;
//  - quality: share of inspected quantity accepted at receipt (MFG-07 quality checks);
//  - price: bills matched to the PO without a rate above it (VMS-04);
//  - response: tenders and RFQs answered out of those invited to.
// Weights 30/20/30/10/10; a measure with no data is left out and the rest scaled up. Grade A 85+, B 70+, C 50+, else D.
// Also corrective action requests (SCAR) the supplier answers from its login, debit notes shown to it, and announcements.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { vpSession } from '../routes/vendorportal.ts';

export const PERF_OPEN = ['/api/vp/performance', '/api/vp/scars/:id/respond', '/api/vp/announcements', '/api/vp/announcements/:id/read'];
const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
export const WEIGHTS = { on_time: 30, in_full: 20, quality: 30, price: 10, response: 10 } as const;
type Key = keyof typeof WEIGHTS;
export type PerfIn = { deliveries: { total: number; on_time: number }; lines: { total: number; full: number }; qc: { inspected: number; rejected: number }; bills: { total: number; clean: number }; bids: { invited: number; answered: number } };

/** Score 0-100 from the measures that have data, and its grade. */
export function scoreOf(x: PerfIn) {
  const pct = (a: number, b: number) => b > 0 ? r1(a / b * 100) : null;
  const m: Record<Key, number | null> = { on_time: pct(x.deliveries.on_time, x.deliveries.total), in_full: pct(x.lines.full, x.lines.total),
    quality: x.qc.inspected > 0 ? r1((1 - x.qc.rejected / x.qc.inspected) * 100) : null, price: pct(x.bills.clean, x.bills.total), response: pct(x.bids.answered, x.bids.invited) };
  const have = (Object.keys(WEIGHTS) as Key[]).filter(k => m[k] != null); const w = have.reduce((s, k) => s + WEIGHTS[k], 0);
  const score = w ? r1(have.reduce((s, k) => s + m[k]! * WEIGHTS[k], 0) / w) : null;
  return { ...m, score, grade: score == null ? null : score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 50 ? 'C' : 'D', measured: have };
}

export function registerVmsPerformance(app: FastifyInstance, db: pg.Pool) {
  const period = (q: any) => { const to = isDate(q?.to) ? q.to : todayIst(); const from = isDate(q?.from) ? q.from : new Date(Date.parse(to) - 365 * 864e5).toISOString().slice(0, 10); return { from, to }; };
  /** The measures of each supplier (or one) in the period. */
  const measures = async (c: string, from: string, to: string, ledger: string | null = null) => {
    const one = ledger ? 'and x.ledger = $4' : ''; const args = ledger ? [c, from, to, ledger] : [c, from, to];
    const q = async (sql: string) => new Map((await db.query(sql, args)).rows.map((r: any) => [r.ledger, r]));
    const del = await q(`select ledger, count(*)::int total, count(*) filter (where on_time)::int on_time from (
        select distinct g.party_ledger_id ledger, g.id, p.id po, g.date <= p.due_date on_time from trade_doc g join trade_doc_line gl on gl.doc_id = g.id join trade_doc p on p.id = gl.from_doc_id and p.kind = 'purchase_order'
        where g.company_id = $1 and g.kind = 'goods_receipt' and g.status <> 'cancelled' and g.date between $2 and $3 and p.due_date is not null) x where true ${one} group by ledger`);
    const lines = await q(`select ledger, count(*)::int total, count(*) filter (where recv >= qty - 0.0005)::int full from (
        select p.party_ledger_id ledger, l.qty::float qty, (select coalesce(sum(gl.qty), 0)::float from trade_doc_line gl join trade_doc g on g.id = gl.doc_id where gl.from_doc_id = p.id and gl.from_line_no = l.line_no and g.kind = 'goods_receipt' and g.status <> 'cancelled' and g.date <= p.due_date) recv
        from trade_doc p join trade_doc_line l on l.doc_id = p.id where p.company_id = $1 and p.kind = 'purchase_order' and p.status <> 'cancelled' and p.due_date between $2 and least($3::date, (now() at time zone 'Asia/Kolkata')::date)) x where true ${one} group by ledger`);
    const qc = await q(`select ledger, sum(insp)::float inspected, sum(rej)::float rejected from (select party_ledger_id ledger, qty_inspected insp, qty_rejected rej from qc_inspection where company_id = $1 and stage = 'receipt' and status = 'posted' and date between $2 and $3) x where true ${one} group by ledger`);
    const bills = await q(`select ledger, count(*)::int total, count(*) filter (where not issues @> '[{"key":"rate"}]')::int clean from (select m.ledger_id ledger, m.issues from vms_bill_match m join voucher v on v.id = m.voucher_id where m.company_id = $1 and m.result <> 'no_po' and v.status = 'posted' and v.date between $2 and $3) x where true ${one} group by ledger`);
    const bids = await q(`select ledger, count(*)::int invited, count(*) filter (where answered)::int answered from (
        select b.ledger_id ledger, b.status = 'submitted' answered from vms_tender_bidder b join vms_tender t on t.id = b.tender_id where t.company_id = $1 and t.status <> 'draft' and t.bid_due::date between $2 and $3 and t.bid_due < now()
        union all select v.ledger_id, v.status = 'quoted' from rfq_vendor v join rfq r on r.id = v.rfq_id where r.company_id = $1 and r.due_on between $2 and least($3::date, (now() at time zone 'Asia/Kolkata')::date)) x where true ${one} group by ledger`);
    const ids = new Set([...del.keys(), ...lines.keys(), ...qc.keys(), ...bills.keys(), ...bids.keys()].filter(Boolean));
    return [...ids].map(id => { const x: PerfIn = { deliveries: del.get(id) ?? { total: 0, on_time: 0 }, lines: lines.get(id) ?? { total: 0, full: 0 }, qc: qc.get(id) ?? { inspected: 0, rejected: 0 }, bills: bills.get(id) ?? { total: 0, clean: 0 }, bids: bids.get(id) ?? { invited: 0, answered: 0 } };
      return { ledger_id: id as string, ...x, ...scoreOf(x) }; }); };
  const scarList = async (c: string, ledger?: string) => (await db.query(`select s.id, s.number, s.ledger_id, l.name supplier, s.title, s.issue, s.source, s.ref, to_char(s.due_on,'YYYY-MM-DD') due_on, s.status, s.root_cause, s.action, to_char(s.action_by,'YYYY-MM-DD') action_by,
      to_char(s.responded_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') responded_at, s.responded_by, s.rounds, s.close_note, to_char(s.created_at at time zone 'Asia/Kolkata','YYYY-MM-DD') raised_on, s.status <> 'closed' and s.due_on < (now() at time zone 'Asia/Kolkata')::date overdue
    from vms_scar s join ledger l on l.id = s.ledger_id where s.company_id = $1 and ($2::uuid is null or s.ledger_id = $2) order by s.status = 'closed', s.due_on limit 300`, [c, ledger ?? null])).rows;

  // ---------- buyer ----------
  app.get('/api/vms/performance', h(async (req) => { const c = companyOf(req); const p = period(req.query); const rows = await measures(c, p.from, p.to);
    const names = new Map((await db.query(`select id, name, msme_type from ledger where company_id = $1 and id = any($2::uuid[])`, [c, rows.map(r => r.ledger_id)])).rows.map((r: any) => [r.id, r]));
    const scars = new Map((await db.query(`select ledger_id, count(*)::int n from vms_scar where company_id = $1 and status <> 'closed' group by 1`, [c])).rows.map((r: any) => [r.ledger_id, r.n]));
    const list = rows.map(r => ({ ...r, name: names.get(r.ledger_id)?.name, msme_type: names.get(r.ledger_id)?.msme_type ?? null, open_scars: scars.get(r.ledger_id) ?? 0 })).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    const g = (x: string) => list.filter(r => r.grade === x).length;
    return { ...p, suppliers: list, counts: { A: g('A'), B: g('B'), C: g('C'), D: g('D'), open_scars: [...scars.values()].reduce((a, n) => a + n, 0) } }; }));
  app.get('/api/vms/performance/:ledger', h(async (req) => { const c = companyOf(req); const p = period(req.query); const id = (req.params as any).ledger; if (!isUuid(id)) throw new Bad('No supplier like that', 404);
    const l = (await db.query(`select id, name from ledger where id = $1 and company_id = $2`, [id, c])).rows[0]; if (!l) throw new Bad('No supplier like that', 404);
    const m = (await measures(c, p.from, p.to, id))[0] ?? { ledger_id: id, ...scoreOf({ deliveries: { total: 0, on_time: 0 }, lines: { total: 0, full: 0 }, qc: { inspected: 0, rejected: 0 }, bills: { total: 0, clean: 0 }, bids: { invited: 0, answered: 0 } }) };
    const late = (await db.query(`select distinct g.number grn, to_char(g.date,'YYYY-MM-DD') date, p.number po, to_char(p.due_date,'YYYY-MM-DD') due, g.date - p.due_date days_late from trade_doc g join trade_doc_line gl on gl.doc_id = g.id join trade_doc p on p.id = gl.from_doc_id and p.kind = 'purchase_order'
      where g.company_id = $1 and g.party_ledger_id = $2 and g.kind = 'goods_receipt' and g.status <> 'cancelled' and g.date between $3 and $4 and g.date > p.due_date order by 2 desc limit 20`, [c, id, p.from, p.to])).rows;
    const rejects = (await db.query(`select q.number, to_char(q.date,'YYYY-MM-DD') date, i.name item, q.qty_inspected::float inspected, q.qty_rejected::float rejected, q.reason from qc_inspection q join item i on i.id = q.item_id
      where q.company_id = $1 and q.party_ledger_id = $2 and q.stage = 'receipt' and q.status = 'posted' and q.qty_rejected > 0 and q.date between $3 and $4 order by q.date desc limit 20`, [c, id, p.from, p.to])).rows;
    return { ...p, ...m, name: l.name, late, rejects, scars: await scarList(c, id) }; }));
  app.get('/api/vms/scars', h(async (req) => scarList(companyOf(req))));
  app.post('/api/vms/scars', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {};
    const l = isUuid(b.ledger_id) && (await db.query(`select id, name from ledger where id = $1 and company_id = $2`, [b.ledger_id, c])).rows[0]; if (!l) throw new Bad('Choose the supplier');
    const title = str(b.title, 200), issue = str(b.issue, 3000); if (!title || !issue) throw new Bad('Give a title and describe the problem');
    const due = isDate(b.due_on) ? b.due_on : new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10); if (due < todayIst()) throw new Bad('The reply date cannot be in the past');
    const source = ['quality', 'delivery', 'price'].includes(b.source) ? b.source : 'manual';
    for (let k = 0; k < 5; k++) { const number = 'SCAR/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from vms_scar where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
      try { const r = (await db.query(`insert into vms_scar (company_id, number, ledger_id, title, issue, source, ref, due_on, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [c, number, l.id, title, issue, source, str(b.ref, 100) || null, due, req.user?.id ?? null])).rows[0];
        await audit(db, req, 'vms_scar', r.id, 'insert', null, { number, supplier: l.name, title }); return { id: r.id, number }; } catch (e: any) { if (e.code !== '23505') throw e; } }
    throw new Bad('Could not number it, save again', 409); }));
  app.post('/api/vms/scars/:id/close', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const note = str((req.body as any)?.note, 1000); if (!note) throw new Bad('Say how it was verified (for example: next 3 lots passed inspection)');
    const r = await db.query(`update vms_scar set status = 'closed', close_note = $3, closed_by = $4, closed_at = now() where id::text = $1 and company_id = $2 and status = 'responded' returning id`, [(req.params as any).id, c, note, req.user?.id ?? null]);
    if (!r.rowCount) throw new Bad('Only a request the supplier has answered can be closed', 409); await audit(db, req, 'vms_scar', r.rows[0].id, 'update', { status: 'responded' }, { status: 'closed', note }); return { ok: true }; }));
  app.post('/api/vms/scars/:id/reopen', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const note = str((req.body as any)?.note, 1000); if (!note) throw new Bad('Tell the supplier what is still missing');
    const due = isDate((req.body as any)?.due_on) ? (req.body as any).due_on : new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    const r = await db.query(`update vms_scar set status = 'open', rounds = rounds + 1, close_note = $3, due_on = $4 where id::text = $1 and company_id = $2 and status = 'responded' returning id`, [(req.params as any).id, c, note, due]);
    if (!r.rowCount) throw new Bad('Only an answered request can be sent back', 409); await audit(db, req, 'vms_scar', r.rows[0].id, 'update', { status: 'responded' }, { status: 'open', note }); return { ok: true }; }));
  app.get('/api/vms/announcements', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select a.id, a.title, a.body, a.category, to_char(a.from_on,'YYYY-MM-DD') from_on, to_char(a.to_on,'YYYY-MM-DD') to_on, (select count(*)::int from vms_announcement_read r where r.announcement_id = a.id) reads,
      (now() at time zone 'Asia/Kolkata')::date between a.from_on and a.to_on live from vms_announcement a where a.company_id = $1 order by a.from_on desc limit 200`, [c])).rows; }));
  app.post('/api/vms/announcements', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {};
    const title = str(b.title, 200), body = str(b.body, 4000); if (!title || !body) throw new Bad('Give a title and the message');
    const from = isDate(b.from_on) ? b.from_on : todayIst(), to = isDate(b.to_on) ? b.to_on : new Date(Date.parse(from) + 30 * 864e5).toISOString().slice(0, 10); if (to < from) throw new Bad('It must end on or after it starts');
    const r = (await db.query(`insert into vms_announcement (company_id, title, body, category, from_on, to_on, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [c, title, body, str(b.category, 60) || null, from, to, req.user?.id ?? null])).rows[0];
    await audit(db, req, 'vms_announcement', r.id, 'insert', null, { title }); return { id: r.id }; }));
  app.post('/api/vms/announcements/:id/end', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req);
    await db.query(`update vms_announcement set from_on = least(from_on, (now() at time zone 'Asia/Kolkata')::date - 1), to_on = (now() at time zone 'Asia/Kolkata')::date - 1 where id::text = $1 and company_id = $2`, [(req.params as any).id, c]); return { ok: true }; }));

  // ---------- supplier ----------
  const annFor = (c: string, ledger: string) => db.query(`select a.id, a.title, a.body, to_char(a.from_on,'YYYY-MM-DD') from_on, exists (select 1 from vms_announcement_read r where r.announcement_id = a.id and r.ledger_id = $2) read
    from vms_announcement a where a.company_id = $1 and (now() at time zone 'Asia/Kolkata')::date between a.from_on and a.to_on and (a.category is null or exists (select 1 from supplier_category sc where sc.company_id = $1 and sc.ledger_id = $2 and sc.category = a.category and sc.approved)) order by a.from_on desc`, [c, ledger]).then(r => r.rows);
  app.get('/api/vp/performance', h(async (req) => { const v = await vpSession(req); const p = period({});
    const m = (await measures(v.company_id, p.from, p.to, v.ledger_id))[0] ?? null;
    const dn = (await db.query(`select v.number, to_char(v.date,'YYYY-MM-DD') date, v.ref_no, v.narration, (select sum(vl.dr)::float from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = $2) amount
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and v.party_ledger_id = $2 and vt.base_type = 'debitnote' and v.status = 'posted' and v.date >= (now() at time zone 'Asia/Kolkata')::date - 365 order by v.date desc limit 50`, [v.company_id, v.ledger_id])).rows;
    return { ...p, score: m, scars: (await scarList(v.company_id, v.ledger_id)).map(({ supplier, ...s }: any) => s), debit_notes: dn }; }));
  app.post('/api/vp/scars/:id/respond', h(async (req) => { const v = await vpSession(req); const b: any = req.body || {};
    const root = str(b.root_cause, 2000), action = str(b.action, 2000); if (!root || !action) throw new Bad('Give the root cause and the corrective action');
    const by = isDate(b.action_by) ? b.action_by : null; if (!by) throw new Bad('Give the date the action will be done by');
    const r = await db.query(`update vms_scar set status = 'responded', root_cause = $4, action = $5, action_by = $6, responded_at = now(), responded_by = $7 where id::text = $1 and company_id = $2 and ledger_id = $3 and status = 'open' returning id`,
      [(req.params as any).id, v.company_id, v.ledger_id, root, action, by, v.email]);
    if (!r.rowCount) throw new Bad('No open request like that', 404);
    await db.query(`insert into audit_log (company_id, entity, entity_id, action, after) values ($1,'vms_scar',$2,'update',$3)`, [v.company_id, r.rows[0].id, JSON.stringify({ status: 'responded', by: v.email })]); return { ok: true }; }));
  app.get('/api/vp/announcements', h(async (req) => { const v = await vpSession(req); return annFor(v.company_id, v.ledger_id); }));
  app.post('/api/vp/announcements/:id/read', h(async (req) => { const v = await vpSession(req); const id = (req.params as any).id; if (!isUuid(id)) throw new Bad('Not found', 404);
    await db.query(`insert into vms_announcement_read (announcement_id, ledger_id) select a.id, $2 from vms_announcement a where a.id = $1 and a.company_id = $3 on conflict do nothing`, [id, v.ledger_id, v.company_id]); return { ok: true }; }));
}
