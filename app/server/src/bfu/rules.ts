// BFU-03 bank rules (narration, UPI ID, mode, amount and side -> ledger, post on import or on a click) and BFU-04 UPI:
// the company's own UPI IDs, its parties' UPI IDs (typed or learned), UPI collections fitted to open invoices, and a
// UPI payment link / QR for any amount.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import QRCode from 'qrcode';
import { Bad, companyOf, h, str, todayIst } from '../routes/common.ts';
import { books, edit } from './common.ts';
import { ruleProblem, ruleFits, fillNarration, readNarration, r2, isDate, type Rule } from './core.ts';
import { rules, lines, upiCandidates } from './engine.ts';

const VPA = /^[a-z0-9._-]{2,256}@[a-z][a-z0-9.-]{1,63}$/;
const MODES = ['UPI', 'IMPS', 'NEFT', 'RTGS', 'ACH', 'CHEQUE', 'CASH', 'CARD', 'CHARGES', 'INTEREST', 'OTHER'];

export function registerBfuRules(app: FastifyInstance, db: pg.Pool) {
  const B = books(app, db);
  const clean = async (c: string, b: any): Promise<Omit<Rule, 'id' | 'active'>> => {
    const x: any = { name: str(b.name, 80), priority: Number.isInteger(+b.priority) ? +b.priority : 100, bank_ledger_id: b.bank_ledger_id ? (await B.bankLedger(c, b.bank_ledger_id)).id : null,
      side: ['in', 'out', 'any'].includes(b.side) ? b.side : 'any', op: ['contains', 'starts', 'equals', 'regex', 'vpa'].includes(b.op) ? b.op : 'contains', value: str(b.value, 200),
      mode: b.mode ? String(b.mode).toUpperCase() : null, amount_min: b.amount_min === '' || b.amount_min == null ? null : r2(+b.amount_min), amount_max: b.amount_max === '' || b.amount_max == null ? null : r2(+b.amount_max),
      narration: str(b.narration, 200) || null, auto_post: !!b.auto_post };
    if (x.mode && !MODES.includes(x.mode)) throw new Bad('Choose the payment mode from the list');
    if (x.op === 'vpa') x.value = x.value.toLowerCase();
    const p = ruleProblem(x); if (p) throw new Bad(p);
    const t = await B.ledgerOf(c, b.target_ledger_id); if (['bank', 'bod'].includes(t.code) && x.bank_ledger_id === t.id) throw new Bad('Post to a ledger other than the bank itself');
    return { ...x, target_ledger_id: t.id };
  };
  app.get('/api/bfu/rules', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select r.id, r.name, r.priority, r.bank_ledger_id, b.name bank, r.side, r.op, r.value, r.mode, r.amount_min::float, r.amount_max::float, r.target_ledger_id, t.name target,
        r.narration, r.auto_post, r.active, r.hits, to_char(r.last_hit,'YYYY-MM-DD') last_hit from bfu_rule r join ledger t on t.id = r.target_ledger_id left join ledger b on b.id = r.bank_ledger_id
      where r.company_id = $1 order by r.priority, r.name`, [c])).rows; }));
  app.post('/api/bfu/rules', h(async (req) => { edit(req); const c = companyOf(req); const x = await clean(c, req.body || {});
    const r = (await db.query(`insert into bfu_rule (company_id, name, priority, bank_ledger_id, side, op, value, mode, amount_min, amount_max, target_ledger_id, narration, auto_post) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [c, x.name, x.priority, x.bank_ledger_id, x.side, x.op, x.value, x.mode, x.amount_min, x.amount_max, x.target_ledger_id, x.narration, x.auto_post])).rows[0]; return { id: r.id }; }));
  app.put('/api/bfu/rules/:id', h(async (req) => { edit(req); const c = companyOf(req); const x = await clean(c, req.body || {});
    const r = await db.query(`update bfu_rule set name = $3, priority = $4, bank_ledger_id = $5, side = $6, op = $7, value = $8, mode = $9, amount_min = $10, amount_max = $11, target_ledger_id = $12, narration = $13, auto_post = $14, active = $15
      where id = $1 and company_id = $2`, [req.params.id, c, x.name, x.priority, x.bank_ledger_id, x.side, x.op, x.value, x.mode, x.amount_min, x.amount_max, x.target_ledger_id, x.narration, x.auto_post, req.body?.active !== false]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No such rule', 404); return { ok: true }; }));
  app.delete('/api/bfu/rules/:id', h(async (req) => { edit(req); const c = companyOf(req);
    const r = await db.query(`delete from bfu_rule where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rowCount: 0 })); if (!r.rowCount) throw new Bad('No such rule', 404); return { ok: true }; }));
  /** Try a rule (saved or not) on the lines not yet in the books: which would it post? */
  app.post('/api/bfu/rules/test', h(async (req) => { const c = companyOf(req); const x = await clean(c, req.body || {});
    const ls = await lines(db, c, { open: true, ledger: x.bank_ledger_id });
    const hit = ls.filter(l => ruleFits({ ...x, id: 'test', active: true } as Rule, l));
    const earlier = (await rules(db, c)).filter(r => r.active && r.id !== req.body?.id && r.priority < x.priority);
    return { lines: ls.length, hits: hit.length, total: r2(hit.reduce((s, l) => s + l.deposit + l.withdrawal, 0)),
      sample: hit.slice(0, 20).map(l => ({ date: l.date, description: l.description, amount: l.deposit || -l.withdrawal, narration: fillNarration(x.narration, l), taken_by: earlier.find(r => ruleFits(r, l))?.name ?? null })) }; }));
  /** A rule made from a line: same UPI ID if it has one, else the stable words of its narration. */
  app.get('/api/bfu/rules/from-line/:sid', h(async (req) => { const c = companyOf(req); const l = (await lines(db, c, { ids: [String(req.params.sid)] }).catch(() => []))[0]; if (!l) throw new Bad('No such statement line', 404);
    const rd = readNarration(l.description); const words = l.description.toUpperCase().replace(/\d+/g, ' ').replace(/[^A-Z@. ]+/g, ' ').split(' ').filter(w => w.length > 2 && !['UPI', 'NEFT', 'IMPS', 'RTGS', 'P2A', 'P2M'].includes(w)).slice(0, 3).join(' ');
    return { name: (l.name || words || 'Bank rule').slice(0, 60), side: l.deposit > 0 ? 'in' : 'out', op: l.vpa ? 'vpa' : 'contains', value: l.vpa || words, mode: rd.mode === 'OTHER' ? '' : rd.mode, bank_ledger_id: l.ledger_id, priority: 100, narration: '{desc}' }; }));

  // ---------- UPI IDs ----------
  app.get('/api/bfu/vpas', h(async (req) => { const c = companyOf(req);
    return (await db.query(`select v.id, v.vpa, v.own, v.bank_ledger_id, b.name bank, v.party_ledger_id, p.name party, v.label, v.source, to_char(v.created_at,'YYYY-MM-DD') added,
        (select count(*)::int from bfu_line x where x.company_id = v.company_id and x.vpa = v.vpa) lines
      from bfu_vpa v left join ledger b on b.id = v.bank_ledger_id left join ledger p on p.id = v.party_ledger_id where v.company_id = $1 order by v.own desc, coalesce(p.name, b.name), v.vpa`, [c])).rows; }));
  app.post('/api/bfu/vpas', h(async (req) => { edit(req); const c = companyOf(req); const b = req.body || {};
    const vpa = str(b.vpa, 300).toLowerCase(); if (!VPA.test(vpa)) throw new Bad('Give a UPI ID like name@bank');
    const own = !!b.own; const bank = own ? (await B.bankLedger(c, b.bank_ledger_id)).id : null; const party = own ? null : (await B.ledgerOf(c, b.party_ledger_id)).id;
    try { const r = (await db.query(`insert into bfu_vpa (company_id, vpa, own, bank_ledger_id, party_ledger_id, label) values ($1,$2,$3,$4,$5,$6) returning id`, [c, vpa, own, bank, party, str(b.label, 80) || null])).rows[0]; return { id: r.id }; }
    catch (e: any) { if (e.code === '23505') throw new Bad(`${vpa} is already saved`, 409); throw e; } }));
  app.delete('/api/bfu/vpas/:id', h(async (req) => { edit(req); const c = companyOf(req);
    const r = await db.query(`delete from bfu_vpa where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rowCount: 0 })); if (!r.rowCount) throw new Bad('No such UPI ID', 404); return { ok: true }; }));

  /** UPI payment link and QR (NPCI deep link): pay to one of our UPI IDs, an amount, a note and a reference (the invoice number). */
  app.get('/api/bfu/upi/link', h(async (req) => { const c = companyOf(req); const q = req.query || {};
    const own = (await db.query(`select v.vpa, coalesce(v.label, co.name) pn from bfu_vpa v join company co on co.id = v.company_id where v.company_id = $1 and v.own and ($2 = '' or v.vpa = $2) order by v.created_at limit 1`, [c, String(q.vpa || '')])).rows[0];
    if (!own) throw new Bad('Add the company\'s own UPI ID first (UPI IDs, "Ours")');
    const am = q.amount ? r2(+q.amount) : null; if (am != null && !(am > 0 && am <= 1e7)) throw new Bad('Give an amount above zero');
    const tr = str(q.ref, 35).replace(/[^A-Za-z0-9/_-]/g, ''); const tn = str(q.note, 50);
    const link = 'upi://pay?' + [['pa', own.vpa], ['pn', own.pn], ['am', am?.toFixed(2)], ['cu', 'INR'], ['tn', tn], ['tr', tr]].filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
    return { vpa: own.vpa, name: own.pn, amount: am, link, qr: await QRCode.toDataURL(link, { margin: 1, width: 240 }) }; }));

  /** UPI collections: credits by UPI and IMPS, how each got into the books, and the invoice each still unposted one fits. */
  app.get('/api/bfu/upi/collections', h(async (req) => { const c = companyOf(req); const q = req.query || {}; const to = isDate(q.to) ? q.to : todayIst();
    const from = isDate(q.from) ? q.from : to.slice(0, 8) + '01';
    const ls = (await lines(db, c, { from, to })).filter(l => l.deposit > 0 && ['UPI', 'IMPS'].includes(String(l.mode || '')));
    const cand = new Map((await upiCandidates(db, B, c, ls)).map(x => [x.line.id, { fits: x.fits, sure: x.sure }]));
    const own = new Map((await db.query(`select v.vpa, v.label, p.name party from bfu_vpa v left join ledger p on p.id = v.party_ledger_id where v.company_id = $1`, [c])).rows.map((r: any) => [r.vpa, r]));
    const rows = ls.map(l => ({ ...l, party: l.vpa ? own.get(l.vpa)?.party ?? null : null, ...(cand.get(l.id) ?? { fits: [], sure: null }) }));
    const byDay: Record<string, { n: number; amount: number }> = {}; for (const l of rows) { const d = byDay[l.date] ?? (byDay[l.date] = { n: 0, amount: 0 }); d.n++; d.amount = r2(d.amount + l.deposit); }
    return { from, to, rows, total: r2(rows.reduce((s, l) => s + l.deposit, 0)), in_books: rows.filter(l => l.matched).length, waiting: rows.filter(l => !l.matched).length, sure: rows.filter(l => !l.matched && (l as any).sure).length, by_day: byDay }; }));
}
