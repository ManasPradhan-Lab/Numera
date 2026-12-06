// MFG-07 Quality checks: inspection plans per item, goods received and produced waiting for inspection,
// inspections with results against the plan, rejected quantity moved to the Rejected Stock godown, and rejection rates.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, mustEdit, audit } from './common.ts';

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
type Db = pg.Pool | pg.PoolClient;
const LIVE = `(m.voucher_id is null or exists (select 1 from voucher v where v.id = m.voucher_id and v.status = 'posted' and not v.is_optional))`;

export async function rejectGodown(db: Db, c: string): Promise<{ id: string; name: string }> {
  const g = (await db.query('select id, name from godown where company_id = $1 and is_rejected', [c])).rows[0];
  if (g) return g;
  const taken = (await db.query(`select 1 from godown where company_id = $1 and name = 'Rejected Stock'`, [c])).rows[0];
  return (await db.query(`insert into godown (company_id, name, is_rejected) values ($1, $2, true) on conflict do nothing returning id, name`, [c, taken ? 'Rejected Stock (QC)' : 'Rejected Stock'])).rows[0]
    ?? (await db.query('select id, name from godown where company_id = $1 and is_rejected', [c])).rows[0];
}

type Param = { name: string; min?: number | null; max?: number | null; unit?: string | null; check?: boolean };
/** Is a result within the plan? Range parameters need a number in [min, max]; check parameters need ok = true. */
export function judge(params: Param[], results: any[]) {
  const out = params.map(p => {
    const r = (results || []).find((x: any) => x && x.name === p.name) || {};
    if (p.check) return { name: p.name, check: true, ok: r.ok === true, pass: r.ok === true };
    const v = r.value === '' || r.value == null ? null : Number(r.value);
    if (v == null || !Number.isFinite(v)) throw new Bad(`Enter the result for ${p.name}`);
    const pass = (p.min == null || v >= p.min) && (p.max == null || v <= p.max);
    return { name: p.name, value: v, min: p.min ?? null, max: p.max ?? null, unit: p.unit ?? null, pass };
  });
  return { results: out, verdict: out.every(x => x.pass) ? 'pass' : 'fail' as 'pass' | 'fail' };
}

/** Receipts and production lots of planned items not yet inspected (from a date). */
export async function pendingQc(db: Db, c: string, from: string) {
  const rows = (await db.query(`
    select m.item_id, i.name item, i.uqc, coalesce(m.voucher_id, m.trade_doc_id, m.stock_doc_id) source_id,
      case when m.voucher_id is not null then 'voucher' when m.trade_doc_id is not null then 'trade_doc' else 'stock_doc' end source_kind,
      case when m.kind = 'produce' then 'production' else 'receipt' end stage,
      coalesce(v.number, td.number, sd.number) source_no, to_char(min(m.date),'YYYY-MM-DD') date, coalesce(v.party_ledger_id, td.party_ledger_id) party_ledger_id, l.name party,
      (array_agg(m.godown_id order by m.qty desc))[1] godown_id, sum(m.qty)::float qty, p.sample_pct::float sample_pct
    from stock_move m join item i on i.id = m.item_id join qc_plan p on p.item_id = m.item_id and p.company_id = m.company_id
      left join voucher v on v.id = m.voucher_id left join trade_doc td on td.id = m.trade_doc_id left join stock_doc sd on sd.id = m.stock_doc_id
      left join ledger l on l.id = coalesce(v.party_ledger_id, td.party_ledger_id)
    where m.company_id = $1 and m.date >= $2 and m.qty > 0 and ${LIVE}
      and ((m.kind in ('purchase','goods_receipt') and p.on_receipt) or (m.kind = 'produce' and p.on_production and not coalesce((sd.lines -> (m.line_no - 1) ->> 'fixed')::boolean, false)))
      and not exists (select 1 from qc_inspection q where q.company_id = m.company_id and q.source_id = coalesce(m.voucher_id, m.trade_doc_id, m.stock_doc_id) and q.item_id = m.item_id and q.status = 'posted')
    group by 1,2,3,4,5,6,7,9,10,13 order by date, source_no`, [c, from])).rows;
  // A purchase bill made from a goods receipt brings no stock of its own, so it never shows twice.
  return rows.map((r: any) => ({ ...r, qty: r3(r.qty), sample: r.sample_pct ? Math.max(1, Math.ceil(r.qty * r.sample_pct / 100)) : r3(r.qty) }));
}

export function registerQuality(app: FastifyInstance, db: pg.Pool) {
  const inject = async (req: any, url: string, payload: any) => {
    const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body;
  };

  app.get('/api/qc/plans', h(async (req) => (await db.query(`select p.id, p.item_id, i.name item, i.uqc, p.on_receipt, p.on_production, p.sample_pct::float sample_pct, p.parameters, p.notes
    from qc_plan p join item i on i.id = p.item_id where p.company_id = $1 order by i.name`, [companyOf(req)])).rows));
  app.put('/api/qc/plans/:item_id', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    const it = (await db.query('select id, name, is_service from item where id = $1 and company_id = $2', [req.params.item_id, c])).rows[0];
    if (!it || it.is_service) throw new Bad('Choose a stock item');
    const params: Param[] = [];
    for (const [k, p] of (Array.isArray(b.parameters) ? b.parameters : []).entries()) {
      const name = String(p?.name || '').trim().slice(0, 60); if (!name) continue;
      if (params.some(x => x.name === name)) throw new Bad(`${name} is listed twice`);
      if (p.check) { params.push({ name, check: true }); continue; }
      const num = (v: unknown) => v === '' || v == null ? null : Number(v);
      const min = num(p.min), max = num(p.max);
      if ((min != null && !Number.isFinite(min)) || (max != null && !Number.isFinite(max))) throw new Bad(`Parameter ${k + 1}: limits must be numbers`);
      if (min == null && max == null) throw new Bad(`Give a lower or upper limit for ${name}, or make it a pass / fail check`);
      if (min != null && max != null && min > max) throw new Bad(`${name}: lower limit is above the upper limit`);
      params.push({ name, min, max, unit: String(p.unit || '').slice(0, 12) || null });
    }
    if (!params.length) throw new Bad('Add at least one parameter to check');
    const onR = b.on_receipt !== false, onP = !!b.on_production; if (!onR && !onP) throw new Bad('Say when the item is inspected: on receipt, after production, or both');
    const sp = b.sample_pct === '' || b.sample_pct == null ? null : Number(b.sample_pct);
    if (sp != null && !(sp > 0 && sp <= 100)) throw new Bad('Sample size must be between 0 and 100%');
    const r = (await db.query(`insert into qc_plan (company_id, item_id, on_receipt, on_production, sample_pct, parameters, notes) values ($1,$2,$3,$4,$5,$6,$7)
      on conflict (company_id, item_id) do update set on_receipt = excluded.on_receipt, on_production = excluded.on_production, sample_pct = excluded.sample_pct, parameters = excluded.parameters, notes = excluded.notes returning id`,
      [c, it.id, onR, onP, sp, JSON.stringify(params), String(b.notes || '').slice(0, 300) || null])).rows[0];
    await audit(db, req, 'qc_plan', r.id, 'update', null, { item: it.name, parameters: params.length });
    return { id: r.id, item: it.name };
  }));
  app.delete('/api/qc/plans/:item_id', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req);
    const r = (await db.query('delete from qc_plan where item_id = $1 and company_id = $2 returning id', [req.params.item_id, c])).rows[0]; if (!r) throw new Bad('No plan for that item', 404);
    await audit(db, req, 'qc_plan', r.id, 'delete', null, null); return { ok: true };
  }));

  app.get('/api/qc/pending', h(async (req) => {
    const c = companyOf(req); const from = isDate(req.query?.from) ? req.query.from : '2000-01-01';
    const rows = await pendingQc(db, c, from);
    const plans = new Map((await db.query('select item_id, parameters from qc_plan where company_id = $1', [c])).rows.map((p: any) => [p.item_id, p.parameters]));
    return rows.map((r: any) => ({ ...r, parameters: plans.get(r.item_id) || [] }));
  }));

  app.get('/api/qc/inspections', h(async (req) => {
    const c = companyOf(req); const from = isDate(req.query?.from) ? req.query.from : '2000-01-01', to = isDate(req.query?.to) ? req.query.to : '2999-12-31';
    return (await db.query(`select q.id, q.number, to_char(q.date,'YYYY-MM-DD') date, q.stage, q.source_no, l.name party, i.name item, i.uqc, q.qty_received::float qty_received, q.qty_inspected::float qty_inspected,
        q.qty_rejected::float qty_rejected, q.results, q.verdict, q.outcome, q.reason, q.status, q.cancel_reason, sd.number transfer_no
      from qc_inspection q join item i on i.id = q.item_id left join ledger l on l.id = q.party_ledger_id left join stock_doc sd on sd.id = q.transfer_id
      where q.company_id = $1 and q.date between $2 and $3 order by q.date desc, q.number desc`, [c, from, to])).rows;
  }));

  /** Record an inspection of one item of a receipt or production lot. Rejected quantity moves to the Rejected Stock godown. */
  app.post('/api/qc/inspections', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date');
    const src = (await pendingQc(db, c, '2000-01-01')).find(r => r.source_id === b.source_id && r.item_id === b.item_id);
    if (!src) throw new Bad('That receipt is not waiting for inspection (already inspected, cancelled, or the item has no inspection plan)', 409);
    if (b.date < src.date) throw new Bad('Inspection cannot be dated before the goods came in');
    const plan = (await db.query('select parameters from qc_plan where item_id = $1 and company_id = $2', [src.item_id, c])).rows[0];
    const { results, verdict } = judge(plan.parameters, b.results);
    const inspected = b.qty_inspected === '' || b.qty_inspected == null ? src.sample : r3(Number(b.qty_inspected));
    if (!(inspected > 0) || inspected > src.qty + 0.0005) throw new Bad(`Quantity inspected must be between 0 and ${src.qty} ${src.uqc}`);
    const rejected = r3(Number(b.qty_rejected || 0));
    if (!(rejected >= 0) || rejected > src.qty + 0.0005) throw new Bad(`Quantity rejected must be between 0 and ${src.qty} ${src.uqc}`);
    const reason = String(b.reason || '').trim().slice(0, 300);
    if (rejected > 0 && !reason) throw new Bad('Give the reason for rejection');
    if (verdict === 'fail' && rejected === 0 && !reason) throw new Bad('A result is outside its limits: reject some quantity, or give the reason for accepting it (deviation)');
    const outcome = rejected === 0 ? 'accepted' : rejected >= src.qty - 0.0005 ? 'rejected' : 'part';
    let transfer: any = null;
    if (rejected > 0) {
      const rg = await rejectGodown(db, c);
      transfer = await inject(req, '/api/stock/transfers', { date: b.date, from_godown_id: src.godown_id, to_godown_id: rg.id, lines: [{ item_id: src.item_id, qty: rejected }], narration: `Rejected in inspection of ${src.source_no}: ${reason}`.slice(0, 300) });
    }
    try {
      const fy = (await db.query(`select to_char(starts_on,'YY') || '-' || to_char(ends_on,'YY') tag from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, b.date])).rows[0];
      if (!fy) throw new Bad('The date is outside every financial year of this company');
      const pre = `QC/${fy.tag}/`;
      const n = +(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int), 0) n from qc_inspection where company_id = $1 and number like $2`, [c, pre + '%'])).rows[0].n;
      const number = pre + String(n + 1).padStart(4, '0');
      const r = (await db.query(`insert into qc_inspection (company_id, number, date, stage, source_kind, source_id, source_no, party_ledger_id, item_id, godown_id, qty_received, qty_inspected, qty_rejected, results, verdict, outcome, reason, transfer_id, created_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning id`,
        [c, number, b.date, src.stage, src.source_kind, src.source_id, src.source_no, src.party_ledger_id, src.item_id, src.godown_id, src.qty, inspected, rejected, JSON.stringify(results), verdict, outcome, reason || null, transfer?.id ?? null, req.user.id])).rows[0];
      await audit(db, req, 'qc_inspection', r.id, 'insert', null, { number, item: src.item, verdict, outcome, rejected });
      return { id: r.id, number, verdict, outcome, results, transfer_no: transfer?.number ?? null };
    } catch (e) {
      if (transfer) await inject(req, `/api/stock/transfers/${transfer.id}/cancel`, { reason: 'Inspection not saved' }).catch(() => {});
      throw e;
    }
  }));

  app.post('/api/qc/inspections/:id/cancel', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req);
    const q = (await db.query('select id, number, status, transfer_id from qc_inspection where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!q) throw new Bad('No such inspection', 404); if (q.status === 'cancelled') throw new Bad('Already cancelled', 409);
    const reason = String(req.body?.reason || '').trim().slice(0, 300); if (!reason) throw new Bad('Give a reason for cancelling');
    if (q.transfer_id) {
      const t = (await db.query('select status from stock_doc where id = $1', [q.transfer_id])).rows[0];
      if (t?.status === 'posted') await inject(req, `/api/stock/transfers/${q.transfer_id}/cancel`, { reason: `Inspection ${q.number} cancelled` });
    }
    await db.query(`update qc_inspection set status = 'cancelled', cancel_reason = $2 where id = $1`, [q.id, reason]);
    await audit(db, req, 'qc_inspection', q.id, 'cancel', null, { reason });
    return { ok: true };
  }));

  /** Rejection rates by supplier and by item, and how many lots are still waiting. */
  app.get('/api/qc/summary', h(async (req) => {
    const c = companyOf(req); const from = isDate(req.query?.from) ? req.query.from : '2000-01-01', to = isDate(req.query?.to) ? req.query.to : today();
    const q = (k: string, label: string) => db.query(`select ${k} key, ${label} name, count(*)::int lots, sum(q.qty_received)::float received, sum(q.qty_rejected)::float rejected,
        count(*) filter (where q.verdict = 'fail')::int failed, count(*) filter (where q.verdict = 'fail' and q.qty_rejected = 0)::int deviations
      from qc_inspection q join item i on i.id = q.item_id left join ledger l on l.id = q.party_ledger_id
      where q.company_id = $1 and q.status = 'posted' and q.date between $2 and $3 group by 1, 2 order by 2`, [c, from, to]).then(r => r.rows.map((x: any) => ({ ...x,
        rate: x.received ? Math.round(x.rejected / x.received * 1000) / 10 : 0 })));
    const pend = await pendingQc(db, c, '2000-01-01');
    return { from, to, suppliers: await q(`coalesce(q.party_ledger_id::text, q.stage)`, `coalesce(l.name, case q.stage when 'production' then 'Own production' else 'No supplier' end)`),
      items: await q('q.item_id::text', 'i.name'), pending: pend.length, pending_old: pend.filter(p => (Date.parse(to) - Date.parse(p.date)) / 864e5 > 7).length };
  }));
}
