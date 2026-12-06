// MFG-04 Job work (Section 143 CGST Act, Rule 45, Form GST ITC-04).
// Out: goods sent to a job worker on a delivery challan stay the principal's stock, in a godown kept for that job worker.
//   Receipts back either use them up into processed goods (stock journal) or bring them back unprocessed (transfer);
//   waste and process loss are consumed at the job worker. Inputs must come back within 1 year, capital goods within 3,
//   or the sending is a supply on the day sent.
// In: goods received from principals for job work are not our stock: a register of what is held and what went back.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h, mustEdit, audit } from './common.ts';
import { stockValuation } from './stock.ts';
import { setting } from './settings.ts';

const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const today = () => new Date().toLocaleDateString('en-CA');
const addYears = (d: string, y: number) => { const [a, b, c] = d.split('-').map(Number); const x = new Date(Date.UTC(a + y, b - 1, c)); return x.toISOString().slice(0, 10); };
type Db = pg.Pool | pg.PoolClient;

/** The godown that holds our goods at a job worker, made the first time goods are sent. */
export async function jobGodown(db: Db, c: string, party: { id: string; name: string }) {
  const g = (await db.query('select id, name from godown where company_id = $1 and job_ledger_id = $2', [c, party.id])).rows[0];
  if (g) return g;
  let name = `At job worker: ${party.name}`.slice(0, 80);
  if ((await db.query('select 1 from godown where company_id = $1 and name = $2', [c, name])).rows[0]) name = name.slice(0, 74) + ' (JW)';
  return (await db.query('insert into godown (company_id, name, job_ledger_id) values ($1,$2,$3) returning id, name', [c, name, party.id])).rows[0];
}

/** Challans sent to job workers with each line's balance still with the job worker, due date and overdue flag. */
export async function outChallans(db: Db, c: string, opts: { id?: string; on?: string } = {}) {
  const on = opts.on || today();
  const docs = (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, d.party_ledger_id, l.name party, l.gstin, l.state_code, d.nature, d.lines, d.status, d.cancel_reason
    from jobwork_doc d join ledger l on l.id = d.party_ledger_id where d.company_id = $1 and d.direction = 'out' and d.kind = 'send' and ($2::uuid is null or d.id = $2) order by d.date, d.number`, [c, opts.id ?? null])).rows;
  const recs = (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, d.challan_id, d.their_no, to_char(d.their_date,'YYYY-MM-DD') their_date, d.lines, d.made
    from jobwork_doc d where d.company_id = $1 and d.direction = 'out' and d.kind = 'receive' and d.status = 'posted' and d.date <= $2 order by d.date, d.number`, [c, on])).rows;
  return docs.map((d: any) => {
    const mine = recs.filter((r: any) => r.challan_id === d.id);
    const lines = d.lines.map((l: any) => {
      let used = 0, waste = 0;
      for (const r of mine) for (const u of r.lines) if (u.line_no === l.line_no) { used = r3(used + u.qty); waste = r3(waste + (u.waste || 0)); }
      const balance = d.status === 'posted' ? r3(l.qty - used - waste) : 0; const due = addYears(d.date, l.goods_type === 'capital' ? 3 : 1);
      return { ...l, used, waste, balance, due, overdue: balance > 0.0005 && due < on };
    });
    const open = lines.some((l: any) => l.balance > 0.0005);
    return { ...d, lines, receipts: mine, state: d.status === 'cancelled' ? 'Cancelled' : !open ? 'Settled' : mine.length ? 'Part received' : 'With job worker',
      overdue: lines.some((l: any) => l.overdue), due: lines.filter((l: any) => l.balance > 0.0005).map((l: any) => l.due).sort()[0] ?? null };
  });
}

/** ITC-04 period, its due date and frequency from the aggregate turnover of the previous year (over ₹5 crore: half-yearly). */
export async function itc04Period(db: Db, c: string, fy: number, half: 1 | 2 | 0) {
  const aato = Number(await setting(db, c, 'gst.aato_prev')) || 0;
  const halfYearly = aato > 5e7;
  if (!halfYearly || !half) return { frequency: 'annual', from: `${fy}-04-01`, to: `${fy + 1}-03-31`, due: `${fy + 1}-04-25`, label: `FY ${fy}-${String(fy + 1).slice(2)}`, aato };
  return half === 1 ? { frequency: 'half-yearly', from: `${fy}-04-01`, to: `${fy}-09-30`, due: `${fy}-10-25`, label: `Apr–Sep ${fy}`, aato }
    : { frequency: 'half-yearly', from: `${fy}-10-01`, to: `${fy + 1}-03-31`, due: `${fy + 1}-04-25`, label: `Oct ${fy}–Mar ${fy + 1}`, aato };
}

export function registerJobWork(app: FastifyInstance, db: pg.Pool) {
  const inject = async (req: any, url: string, payload: any) => {
    const x = await app.inject({ method: 'POST', url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(x.body || '{}'); if (x.statusCode !== 200) throw new Bad(body.error || 'Could not save', x.statusCode); return body;
  };
  const party = async (c: string, id: unknown) => { const p = (await db.query('select id, name, gstin from ledger where id = $1 and company_id = $2', [id, c])).rows[0]; if (!p) throw new Bad('Choose the party'); return p; };
  const store = async (c: string, id: unknown) => {
    if (id) { const g = (await db.query('select id, is_wip, is_rejected, job_ledger_id from godown where id = $1 and company_id = $2', [id, c])).rows[0]; if (!g) throw new Bad('Choose the godown'); return g.id as string; }
    return (await db.query('select id from godown where company_id = $1 and not is_wip and not is_rejected and job_ledger_id is null order by parent_id nulls first, name limit 1', [c])).rows[0]?.id as string;
  };
  const numberFor = async (c: string, dir: 'out' | 'in', kind: string, date: string) => {
    const fy = (await db.query(`select to_char(starts_on,'YY') || '-' || to_char(ends_on,'YY') tag from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, date])).rows[0];
    if (!fy) throw new Bad('The date is outside every financial year of this company');
    const pre = `${dir === 'out' ? (kind === 'send' ? 'JWO' : 'JWR') : (kind === 'receive' ? 'JWI' : 'JWD')}/${fy.tag}/`;
    const n = +(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int), 0) n from jobwork_doc where company_id = $1 and direction = $2 and number like $3`, [c, dir, pre + '%'])).rows[0].n;
    return pre + String(n + 1).padStart(4, '0');
  };
  const insert = async (req: any, x: any) => (await db.query(`insert into jobwork_doc (company_id, direction, kind, number, date, party_ledger_id, challan_id, their_no, their_date, nature, lines, made, stock_doc_id, waste_doc_id, created_by)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`, [companyOf(req), x.direction, x.kind, x.number, x.date, x.party, x.challan_id ?? null, x.their_no ?? null, isDate(x.their_date) ? x.their_date : null,
    x.nature ?? null, JSON.stringify(x.lines), JSON.stringify(x.made ?? []), x.stock_doc_id ?? null, x.waste_doc_id ?? null, req.user.id])).rows[0].id;

  // ---- Out: our goods to job workers ----
  app.get('/api/jobwork/out', h(async (req) => outChallans(db, companyOf(req), { on: isDate(req.query?.on) ? req.query.on : undefined })));
  app.get('/api/jobwork/out/:id', h(async (req) => { const r = (await outChallans(db, companyOf(req), { id: req.params.id }))[0]; if (!r) throw new Bad('No such challan', 404); return r; }));

  app.post('/api/jobwork/out/challans', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date');
    const p = await party(c, b.party_id);
    const raw = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && l.item_id);
    if (!raw.length) throw new Bad('Add the goods sent');
    const rate = new Map((await stockValuation(db, c, b.date)).map(r => [r.item_id, r.rate]));
    const lines = [];
    for (const [i, l] of raw.entries()) {
      const it = (await db.query('select id, name, uqc, is_service from item where id = $1 and company_id = $2', [l.item_id, c])).rows[0];
      if (!it || it.is_service) throw new Bad(`Line ${i + 1}: choose a stock item`);
      const qty = r3(Number(l.qty)); if (!(qty > 0)) throw new Bad(`Line ${i + 1}: enter the quantity of ${it.name}`);
      const gt = l.goods_type === 'capital' ? 'capital' : 'inputs'; const rt = rate.get(it.id) ?? 0;
      lines.push({ line_no: i + 1, item_id: it.id, item: it.name, uqc: it.uqc, qty, rate: rt, value: r2(qty * rt), goods_type: gt });
    }
    const g = await jobGodown(db, c, p);
    const t = await inject(req, '/api/stock/transfers', { date: b.date, from_godown_id: await store(c, b.from_godown_id), to_godown_id: g.id, lines: lines.map(l => ({ item_id: l.item_id, qty: l.qty })),
      narration: `Sent for job work to ${p.name}`.slice(0, 300) });
    const number = await numberFor(c, 'out', 'send', b.date);
    const id = await insert(req, { direction: 'out', kind: 'send', number, date: b.date, party: p.id, nature: String(b.nature || '').trim().slice(0, 120) || null, lines, stock_doc_id: t.id });
    await audit(db, req, 'jobwork_doc', id, 'insert', null, { number, party: p.name, value: r2(lines.reduce((a, l) => a + l.value, 0)) });
    return { id, number, transfer_no: t.number, godown: g.name };
  }));

  /** Goods back from the job worker against a challan: what of each line was used (and wasted), and what was made. */
  app.post('/api/jobwork/out/receipts', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date');
    const ch = (await outChallans(db, c, { id: b.challan_id }))[0]; if (!ch) throw new Bad('Choose the challan');
    if (ch.status !== 'posted') throw new Bad(`${ch.number} is cancelled`, 409);
    if (b.date < ch.date) throw new Bad(`The receipt cannot be dated before ${ch.number}`);
    const used = (Array.isArray(b.used) ? b.used : []).map((u: any) => ({ line_no: Number(u.line_no), qty: r3(Number(u.qty || 0)), waste: r3(Number(u.waste || 0)) })).filter((u: any) => u.qty > 0 || u.waste > 0);
    if (!used.length) throw new Bad('Say how much of the goods sent came back or were used');
    for (const u of used) {
      const l = ch.lines.find((x: any) => x.line_no === u.line_no); if (!l) throw new Bad('Unknown line of the challan');
      if (u.qty < 0 || u.waste < 0) throw new Bad('Quantities cannot be below nil');
      if (u.qty + u.waste > l.balance + 0.0005) throw new Bad(`Only ${l.balance} ${l.uqc} of ${l.item} is with the job worker on ${ch.number}`);
    }
    const made = (Array.isArray(b.made) ? b.made : []).filter((m: any) => m && m.item_id && Number(m.qty) > 0).map((m: any) => ({ item_id: String(m.item_id), qty: r3(Number(m.qty)) }));
    const g = await jobGodown(db, c, { id: ch.party_ledger_id, name: ch.party }); const into = await store(c, b.to_godown_id);
    const lineOf = (u: any) => ch.lines.find((x: any) => x.line_no === u.line_no);
    let stockDoc: any = null, wasteDoc: any = null;
    const note = `Job work ${ch.number}${b.their_no ? ', their challan ' + String(b.their_no).slice(0, 40) : ''}`;
    if (made.length) {
      if (made.some((m: any) => used.some((u: any) => lineOf(u).item_id === m.item_id))) throw new Bad('Goods coming back as they were sent: record them as a separate receipt with nothing made');
      stockDoc = await inject(req, '/api/stock/journals', { date: b.date, extra_cost: Number(b.job_charges || 0), narration: note,
        consume: used.map((u: any) => ({ item_id: lineOf(u).item_id, qty: r3(u.qty + u.waste), godown_id: g.id })), produce: made.map((m: any) => ({ ...m, godown_id: into })) });
    } else {
      const back = used.filter((u: any) => u.qty > 0);
      if (back.length) stockDoc = await inject(req, '/api/stock/transfers', { date: b.date, from_godown_id: g.id, to_godown_id: into, lines: back.map((u: any) => ({ item_id: lineOf(u).item_id, qty: u.qty })), narration: note + ' (returned unprocessed)' });
      const lost = used.filter((u: any) => u.waste > 0);
      if (lost.length) wasteDoc = await inject(req, '/api/stock/journals', { date: b.date, narration: note + ': process loss and waste at job worker', consume: lost.map((u: any) => ({ item_id: lineOf(u).item_id, qty: u.waste, godown_id: g.id })) });
    }
    const number = await numberFor(c, 'out', 'receive', b.date);
    const id = await insert(req, { direction: 'out', kind: 'receive', number, date: b.date, party: ch.party_ledger_id, challan_id: ch.id, their_no: String(b.their_no || '').slice(0, 40) || null, their_date: b.their_date,
      nature: ch.nature, lines: used, made, stock_doc_id: stockDoc?.id, waste_doc_id: wasteDoc?.id });
    await audit(db, req, 'jobwork_doc', id, 'insert', null, { number, challan: ch.number, made: made.length });
    return { id, number, stock_doc: stockDoc?.number ?? null, waste_doc: wasteDoc?.number ?? null };
  }));

  /** Cancel a challan (only before anything came back) or a receipt; their stock entries are cancelled too. */
  app.post('/api/jobwork/:id/cancel', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req);
    const d = (await db.query('select id, number, direction, kind, status, stock_doc_id, waste_doc_id from jobwork_doc where id = $1 and company_id = $2', [req.params.id, c])).rows[0];
    if (!d) throw new Bad('No such document', 404); if (d.status === 'cancelled') throw new Bad('Already cancelled', 409);
    const reason = String(req.body?.reason || '').trim().slice(0, 300); if (!reason) throw new Bad('Give a reason for cancelling');
    if (d.kind === (d.direction === 'out' ? 'send' : 'receive') && (await db.query(`select 1 from jobwork_doc where challan_id = $1 and status = 'posted'`, [d.id])).rows[0])
      throw new Bad(`Cancel the receipts and returns against ${d.number} first`, 409);
    for (const sid of [d.waste_doc_id, d.stock_doc_id]) {
      if (!sid) continue; const s = (await db.query('select kind, status from stock_doc where id = $1', [sid])).rows[0];
      if (s?.status === 'posted') await inject(req, `/api/stock/${s.kind === 'journal' ? 'journals' : 'transfers'}/${sid}/cancel`, { reason: `${d.number} cancelled` });
    }
    await db.query(`update jobwork_doc set status = 'cancelled', cancel_reason = $2 where id = $1`, [d.id, reason]);
    await audit(db, req, 'jobwork_doc', d.id, 'cancel', null, { reason });
    return { ok: true };
  }));

  // ---- In: principals' goods with us ----
  const inChallans = async (c: string) => {
    const docs = (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, d.party_ledger_id, l.name party, l.gstin, d.their_no, to_char(d.their_date,'YYYY-MM-DD') their_date, d.nature, d.lines, d.status
      from jobwork_doc d join ledger l on l.id = d.party_ledger_id where d.company_id = $1 and d.direction = 'in' and d.kind = 'receive' order by d.date, d.number`, [c])).rows;
    const rets = (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, d.challan_id, d.lines from jobwork_doc d where d.company_id = $1 and d.direction = 'in' and d.kind = 'send' and d.status = 'posted' order by d.date`, [c])).rows;
    return docs.map((d: any) => {
      const mine = rets.filter((r: any) => r.challan_id === d.id);
      const lines = d.lines.map((l: any) => { let back = 0, waste = 0; for (const r of mine) for (const u of r.lines) if (u.line_no === l.line_no) { back = r3(back + u.qty); waste = r3(waste + (u.waste || 0)); }
        return { ...l, returned: back, waste, balance: d.status === 'posted' ? r3(l.qty - back - waste) : 0 }; });
      return { ...d, lines, returns: mine, state: d.status === 'cancelled' ? 'Cancelled' : lines.every((l: any) => l.balance <= 0.0005) ? 'Returned' : mine.length ? 'Part returned' : 'With us' };
    });
  };
  app.get('/api/jobwork/in', h(async (req) => inChallans(companyOf(req))));
  app.post('/api/jobwork/in/receipts', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date');
    const p = await party(c, b.party_id);
    const lines = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && String(l.description || '').trim()).map((l: any, i: number) => {
      const qty = r3(Number(l.qty)); if (!(qty > 0)) throw new Bad(`Line ${i + 1}: enter the quantity`);
      return { line_no: i + 1, description: String(l.description).trim().slice(0, 120), uqc: String(l.uqc || 'NOS').toUpperCase().slice(0, 8), qty, value: r2(Number(l.value || 0)) };
    });
    if (!lines.length) throw new Bad('Add the goods received');
    const number = await numberFor(c, 'in', 'receive', b.date);
    const id = await insert(req, { direction: 'in', kind: 'receive', number, date: b.date, party: p.id, their_no: String(b.their_no || '').slice(0, 40) || null, their_date: b.their_date, nature: String(b.nature || '').slice(0, 120) || null, lines });
    await audit(db, req, 'jobwork_doc', id, 'insert', null, { number, principal: p.name });
    return { id, number };
  }));
  app.post('/api/jobwork/in/returns', h(async (req) => {
    mustEdit(req, 'inv'); const c = companyOf(req); const b = req.body || {};
    if (!isDate(b.date)) throw new Bad('Enter the date');
    const ch = (await inChallans(c)).find((x: any) => x.id === b.challan_id); if (!ch) throw new Bad('Choose the goods received');
    if (ch.status !== 'posted') throw new Bad(`${ch.number} is cancelled`, 409);
    if (b.date < ch.date) throw new Bad(`The return cannot be dated before ${ch.number}`);
    const used = (Array.isArray(b.lines) ? b.lines : []).map((u: any) => ({ line_no: Number(u.line_no), qty: r3(Number(u.qty || 0)), waste: r3(Number(u.waste || 0)) })).filter((u: any) => u.qty > 0 || u.waste > 0);
    if (!used.length) throw new Bad('Say what goes back');
    for (const u of used) { const l = ch.lines.find((x: any) => x.line_no === u.line_no); if (!l) throw new Bad('Unknown line');
      if (u.qty < 0 || u.waste < 0 || u.qty + u.waste > l.balance + 0.0005) throw new Bad(`Only ${l.balance} ${l.uqc} of ${l.description} is with us`); }
    const number = await numberFor(c, 'in', 'send', b.date);
    const id = await insert(req, { direction: 'in', kind: 'send', number, date: b.date, party: ch.party_ledger_id, challan_id: ch.id, nature: ch.nature, lines: used });
    await audit(db, req, 'jobwork_doc', id, 'insert', null, { number, principal: ch.party });
    return { id, number };
  }));

  /** Form GST ITC-04: Table 4 (sent to job workers) and Table 5A (received back), for the period; and what is overdue. */
  app.get('/api/itc04', h(async (req) => {
    const c = companyOf(req); const fy = Number(req.query?.fy) || (() => { const t = today(); const y = +t.slice(0, 4); return +t.slice(5, 7) >= 4 ? y : y - 1; })();
    const per = await itc04Period(db, c, fy, (Number(req.query?.half) || 0) as 0 | 1 | 2);
    const all = await outChallans(db, c, { on: per.to });
    const t4 = all.filter((d: any) => d.status === 'posted' && d.date >= per.from && d.date <= per.to).flatMap((d: any) => d.lines.map((l: any) => ({
      gstin: d.gstin, state: d.state_code, challan_no: d.number, challan_date: d.date, item: l.item, uqc: l.uqc, qty: l.qty, value: l.value, goods_type: l.goods_type })));
    const t5a = all.flatMap((d: any) => d.receipts.filter((r: any) => r.date >= per.from && r.date <= per.to).flatMap((r: any) => r.lines.map((u: any) => {
      const l = d.lines.find((x: any) => x.line_no === u.line_no);
      return { gstin: d.gstin, state: d.state_code, challan_no: d.number, challan_date: d.date, jw_challan_no: r.their_no, jw_challan_date: r.their_date, receipt_no: r.number, receipt_date: r.date,
        nature: d.nature, item: l?.item, uqc: l?.uqc, qty: u.qty, waste: u.waste || 0 };
    })));
    const overdue = all.filter((d: any) => d.status === 'posted').flatMap((d: any) => d.lines.filter((l: any) => l.overdue).map((l: any) => ({ challan_no: d.number, date: d.date, party: d.party, item: l.item, uqc: l.uqc, balance: l.balance, value: r2(l.balance * l.rate), due: l.due, goods_type: l.goods_type })));
    const missingGstin = [...new Set(t4.filter((r: any) => !r.gstin).map((r: any) => r.challan_no))];
    return { ...per, fy, table4: t4, table5a: t5a, overdue, missing_gstin: missingGstin };
  }));
}
