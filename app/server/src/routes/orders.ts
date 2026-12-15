// QT01 Quotation, SO01 Sales order, DC01 Delivery challan, PO01 Purchase order (with approval), GN01 Goods receipt note.
// None of these post to the books. A challan takes stock out and a GRN brings it in; the invoice or bill made from them posts later.
import { vendorBlocked } from './vendors.ts';
import { approvalRule, requestApproval } from './approvals.ts';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { moveStock } from '../lib/stockmove.ts';
import { Bad, companyOf, mustEdit, audit, str, h } from './common.ts';
import { ewbGuard } from './ewaybill.ts';
import { computeInvoice } from './invoices.ts';
import { checkNegative } from './stock.ts';
import { belowListCheck } from './prices.ts';

type Db = pg.Pool | pg.PoolClient;
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;

export const KINDS = {
  quotation:        { prefix: 'QT', side: 'sales', name: 'Quotation', area: 'sales' },
  sales_order:      { prefix: 'SO', side: 'sales', name: 'Sales order', area: 'sales' },
  delivery_challan: { prefix: 'DC', side: 'sales', name: 'Delivery challan', area: 'sales' },
  purchase_order:   { prefix: 'PO', side: 'purchase', name: 'Purchase order', area: 'pur' },
  goods_receipt:    { prefix: 'GRN', side: 'purchase', name: 'Goods receipt note', area: 'inv' },
  rejection_in:     { prefix: 'RIN', side: 'sales', name: 'Rejection in', area: 'sales' },
  rejection_out:    { prefix: 'ROUT', side: 'purchase', name: 'Rejection out', area: 'pur' },
} as const;
/** Rejections only undo part of a challan or GRN that is not yet invoiced: they post nothing to the books. */
export const REJECTION = new Set<string>(['rejection_in', 'rejection_out']);
export type DocKind = keyof typeof KINDS;
/** What each document can be made from. 'sales' and 'purchase' are the invoice and the bill. */
export const SOURCES: Record<string, DocKind[]> = {
  sales_order: ['quotation'], delivery_challan: ['sales_order'], goods_receipt: ['purchase_order'],
  sales: ['sales_order', 'delivery_challan'], purchase: ['purchase_order', 'goods_receipt'],
  rejection_in: ['delivery_challan'], rejection_out: ['goods_receipt'],
};
const MOVES: Partial<Record<DocKind, { move: string; out: boolean }>> = { delivery_challan: { move: 'challan_out', out: true }, goods_receipt: { move: 'goods_receipt', out: false },
  rejection_in: { move: 'rejection_in', out: false }, rejection_out: { move: 'rejection_out', out: true } };
const kindOf = (k: unknown): DocKind => { if (typeof k === 'string' && k in KINDS) return k as DocKind; throw new Bad('Unknown document kind'); };

/** Quantity already delivered, received or invoiced against each line of a document. */
export async function doneQty(db: Db, docId: string): Promise<Map<number, number>> {
  const rows = (await db.query(`select from_line_no n, sum(qty)::float q from (
      select l.from_line_no, l.qty from trade_doc_line l join trade_doc d on d.id = l.doc_id where l.from_doc_id = $1 and d.status <> 'cancelled'
      union all select vi.from_line_no, vi.qty from voucher_item vi join voucher v on v.id = vi.voucher_id where vi.from_doc_id = $1 and v.status <> 'cancelled') x group by 1`, [docId])).rows;
  return new Map(rows.map((r: any) => [r.n, r.q]));
}

/** Open lines of a party's documents that the target document can pick up. */
export async function pendingLines(db: Db, c: string, target: string, partyId: string | null) {
  const kinds = SOURCES[target]; if (!kinds) throw new Bad('Nothing can be pulled into this document');
  const docs = (await db.query(`select d.id, d.kind, d.number, to_char(d.date,'YYYY-MM-DD') date, d.party_ledger_id, d.approval from trade_doc d
    where d.company_id = $1 and d.kind = any($2) and d.status = 'open' and ($3::uuid is null or d.party_ledger_id = $3) order by d.date, d.number`, [c, kinds, partyId])).rows;
  const out: any[] = [];
  for (const d of docs) {
    const done = await doneQty(db, d.id);
    const lines = (await db.query(`select l.*, l.qty::float qty, l.rate::float rate, l.discount_pct::float discount_pct, l.taxable::float taxable, l.tax::float tax, l.factor::float factor, i.name item
      from trade_doc_line l join item i on i.id = l.item_id where l.doc_id = $1 order by l.line_no`, [d.id])).rows;
    for (const l of lines) {
      const left = r3(l.qty - (done.get(l.line_no) || 0));
      if (left > 0.0005) out.push({ doc_id: d.id, doc_kind: d.kind, doc_number: d.number, doc_date: d.date, approval: d.approval, line_no: l.line_no, item_id: l.item_id, item: l.item,
        description: l.description, godown_id: l.godown_id, uqc: l.uqc, qty: l.qty, left, rate: l.rate, discount_pct: l.discount_pct, value: r2((l.taxable + l.tax) * left / l.qty) });
    }
  }
  return out;
}

/** Check the lines that come from earlier documents: same party, open, approved, same item, not more than is left. Returns the source of each line (or null). */
export async function checkLinks(db: Db, c: string, target: string, partyId: string, lines: any[]) {
  const allowed = SOURCES[target] || []; const used = new Map<string, number>(); const out: any[] = [];
  for (const [i, l] of lines.entries()) {
    if (!l.from_doc_id) { out.push(null); continue; }
    const d = (await db.query(`select id, kind, number, status, approval, party_ledger_id from trade_doc where id = $1 and company_id = $2`, [l.from_doc_id, c])).rows[0];
    if (!d) throw new Bad(`Line ${i + 1}: the document it comes from was not found`);
    if (!allowed.includes(d.kind)) throw new Bad(`Line ${i + 1}: a ${KINDS[d.kind as DocKind].name.toLowerCase()} cannot be used here`);
    if (d.party_ledger_id !== partyId) throw new Bad(`Line ${i + 1}: ${d.number} is for another party`);
    if (d.status !== 'open') throw new Bad(`Line ${i + 1}: ${d.number} is ${d.status === 'closed' ? 'short-closed' : 'cancelled'}`);
    if (d.approval !== 'approved') throw new Bad(`Line ${i + 1}: ${d.number} is waiting for approval`);
    const s = (await db.query(`select l.*, l.qty::float qty, l.taxable::float taxable, l.factor::float factor from trade_doc_line l where l.doc_id = $1 and l.line_no = $2`, [d.id, Number(l.from_line_no)])).rows[0];
    if (!s) throw new Bad(`Line ${i + 1}: line ${l.from_line_no} is not on ${d.number}`);
    if (s.item_id !== l.item_id) throw new Bad(`Line ${i + 1}: the item differs from line ${s.line_no} of ${d.number}`);
    const key = d.id + ':' + s.line_no;
    const done = (await doneQty(db, d.id)).get(s.line_no) || 0;
    const left = r3(s.qty - done - (used.get(key) || 0));
    if (Number(l.qty) > left + 0.0005) throw new Bad(`Line ${i + 1}: only ${left} ${s.uqc} of ${d.number} line ${s.line_no} is still open`);
    used.set(key, (used.get(key) || 0) + Number(l.qty));
    out.push({ doc: d, line: s });
  }
  return out;
}

/** GRN stock is valued at the order rate until the bill comes; then at the bill's rate. Called after a bill is saved or cancelled. */
export async function revalueReceipt(db: Db, docId: string) {
  const lines = (await db.query(`select line_no, qty::float qty, taxable::float taxable from trade_doc_line where doc_id = $1`, [docId])).rows;
  for (const l of lines) {
    const b = (await db.query(`select coalesce(sum(vi.qty),0)::float q, coalesce(sum(vi.taxable + vi.charge_share + case when vi.itc = 'blocked' then vi.cgst + vi.sgst + vi.igst + vi.cess else 0 end),0)::float t from voucher_item vi join voucher v on v.id = vi.voucher_id
      where vi.from_doc_id = $1 and vi.from_line_no = $2 and v.status <> 'cancelled'`, [docId, l.line_no])).rows[0];
    const value = r2(b.t + Math.max(0, l.qty - b.q) * (l.taxable / l.qty));
    await db.query('update stock_move set value = $3 where trade_doc_id = $1 and line_no = $2', [docId, l.line_no, value]);
  }
}

/** Customer's exposure: balance in the books plus goods delivered on challan and not yet invoiced. Refuses or warns per setting. */
export async function creditCheck(db: Db, c: string, req: any, partyId: string, amount: number, override: boolean) {
  const p = (await db.query(`select l.name, l.credit_limit::float lim, l.opening_balance::float ob,
      coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id), 0)::float mv from ledger l where l.id = $1`, [partyId])).rows[0];
  if (!p?.lim) return null;
  const mode = (await db.query(`select coalesce((select value #>> '{}' from company_setting where company_id = $1 and key = 'sales.credit_limit_check'),
      (select value #>> '{}' from setting_default where key = 'sales.credit_limit_check'), 'block') m`, [c])).rows[0].m;
  if (mode === 'off') return null;
  const challans = (await pendingLines(db, c, 'sales', partyId)).filter(x => x.doc_kind === 'delivery_challan').reduce((a, x) => a + x.value, 0);
  const exposure = r2(p.ob + p.mv + challans);
  if (exposure + amount <= p.lim + 0.004) return null;
  const msg = `${p.name} would owe ₹${r2(exposure + amount).toLocaleString('en-IN')} against a credit limit of ₹${p.lim.toLocaleString('en-IN')}`;
  if (mode === 'warn' || (override && req.user?.role === 'owner')) return msg;
  throw new Bad(msg + (req.user?.role === 'owner' ? '. Tick "Allow over limit" to go ahead' : '. Ask the owner to allow it'), 409);
}

async function nextNumber(db: Db, c: string, kind: DocKind, date: string) {
  const fy = (await db.query(`select starts_on, ends_on, to_char(starts_on,'YY') || '-' || to_char(ends_on,'YY') tag from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, date])).rows[0];
  if (!fy) throw new Bad('The date is outside every financial year of this company');
  await db.query('select pg_advisory_xact_lock(hashtext($1))', [c + kind]);
  const pre = `${KINDS[kind].prefix}/${fy.tag}/`;
  const n = +(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int), 0) n from trade_doc where company_id = $1 and kind = $2 and number like $3`, [c, kind, pre + '%'])).rows[0].n;
  return pre + String(n + 1).padStart(4, '0');
}

export async function load(db: Db, c: string, id: string) {
  const d = (await db.query(`select d.*, to_char(d.date,'YYYY-MM-DD') date, to_char(d.due_date,'YYYY-MM-DD') due_date, to_char(d.ref_date,'YYYY-MM-DD') ref_date, p.name party,
      u.name approved_by_name from trade_doc d join ledger p on p.id = d.party_ledger_id left join app_user u on u.id = d.approved_by where d.id = $1 and d.company_id = $2`, [id, c])).rows[0];
  if (!d) throw new Bad('No such document', 404);
  const done = await doneQty(db, d.id);
  d.lines = (await db.query(`select l.line_no, l.item_id, i.name item, i.hsn, i.is_service, l.description, l.godown_id, g.name godown, l.qty::float qty, l.uqc, l.rate::float rate, l.discount_pct::float discount_pct,
      l.taxable::float taxable, l.gst_rate::float gst_rate, l.tax::float tax, l.from_doc_id, l.from_line_no, f.number from_number
    from trade_doc_line l join item i on i.id = l.item_id left join godown g on g.id = l.godown_id left join trade_doc f on f.id = l.from_doc_id where l.doc_id = $1 order by l.line_no`, [d.id])).rows
    .map((l: any) => ({ ...l, done: r3(done.get(l.line_no) || 0), left: r3(l.qty - (done.get(l.line_no) || 0)) }));
  d.made = (await db.query(`select distinct x.id, x.kind, x.number, x.date from (
      select t.id, t.kind, t.number, to_char(t.date,'YYYY-MM-DD') date from trade_doc_line l join trade_doc t on t.id = l.doc_id where l.from_doc_id = $1 and t.status <> 'cancelled'
      union all select v.id, vt.base_type, v.number, to_char(v.date,'YYYY-MM-DD') from voucher_item vi join voucher v on v.id = vi.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
        where vi.from_doc_id = $1 and v.status <> 'cancelled') x order by x.date`, [d.id])).rows;
  d.state = stateOf(d);
  // UX-05: state names, place-of-supply name and the party's address for the print.
  const x = (await db.query(`select (select name from state where code = $1) ps, (select name from state where code = $2) ss, (select name from state where code = $3) pos,
      (select contact from ledger where id = $4) contact`, [d.doc?.party?.state || null, d.doc?.supplier?.state || null, d.doc?.pos || null, d.party_ledger_id])).rows[0];
  d.state_names = { party: x.ps, supplier: x.ss }; d.pos_name = x.pos; d.party_contact = x.contact || {};
  // PRN-01: a quotation prints our bank account, as the invoice does.
  if (d.kind === 'quotation') d.bank = (await db.query(`select l.name, l.bank->>'acno' acno, l.bank->>'ifsc' ifsc from ledger l join account_group g on g.id = l.group_id
    where l.company_id = $1 and g.code = 'bank' and l.is_active and coalesce(l.bank->>'acno','') <> '' order by l.created_at limit 1`, [c])).rows[0] || null;
  return d;
}
const stateOf = (d: any) => d.status === 'cancelled' ? 'Cancelled' : REJECTION.has(d.kind) ? 'Posted' : d.status === 'closed' ? 'Short closed' : d.approval === 'pending' ? 'Awaiting approval'
  : d.lines.every((l: any) => l.left <= 0.0005) ? 'Completed' : d.lines.some((l: any) => l.done > 0) ? 'Part done' : 'Open';

export function registerOrders(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/orders', h(async (req) => {
    const c = companyOf(req); const kind = kindOf(req.query?.kind);
    const rows = (await db.query(`select d.id from trade_doc d where d.company_id = $1 and d.kind = $2 order by d.date desc, d.number desc limit 300`, [c, kind])).rows;
    const out = [];
    for (const r of rows) { const d = await load(db, c, r.id);
      out.push({ id: d.id, number: d.number, date: d.date, party: d.party, ref_no: d.ref_no, due_date: d.due_date, total: d.doc?.totals?.total ?? 0, state: d.state,
        qty: r3(d.lines.reduce((a: number, l: any) => a + l.qty, 0)), left: r3(d.lines.reduce((a: number, l: any) => a + Math.max(0, l.left), 0)) }); }
    return out;
  }));

  app.get('/api/orders/pending', h(async (req) => pendingLines(db, companyOf(req), String(req.query?.for || ''), req.query?.party_id || null)));

  app.get('/api/orders/:id', h(async (req) => load(db, companyOf(req), req.params.id)));

  app.post('/api/orders', h(async (req) => {
    const b = req.body || {}; const kind = kindOf(b.kind); const K = KINDS[kind]; mustEdit(req, K.area as any);
    const c = companyOf(req);
    if (!isDate(b.date)) throw new Bad('Enter the date');
    if (b.due_date && !isDate(b.due_date)) throw new Bad('Enter a valid date for ' + (kind === 'quotation' ? 'valid until' : 'delivery by'));
    if (b.due_date && b.due_date < b.date) throw new Bad('The ' + (kind === 'quotation' ? 'valid-until' : 'delivery') + ' date is before the document date');
    const raw = (Array.isArray(b.lines) ? b.lines : []).filter((l: any) => l && l.item_id);
    const cl = await db.connect();
    try {
      await cl.query('begin');
      // Lines picked from an earlier document keep its rate, discount and unit.
      for (const l of raw) if (l.from_doc_id) {
        const s = (await cl.query('select rate, discount_pct, uqc, godown_id from trade_doc_line where doc_id = $1 and line_no = $2', [l.from_doc_id, Number(l.from_line_no)])).rows[0];
        if (s) { l.uqc = s.uqc; if (l.rate == null || l.rate === '') l.rate = s.rate; if (l.discount_pct == null || l.discount_pct === '') l.discount_pct = s.discount_pct; if (!l.godown_id) l.godown_id = s.godown_id; }
      }
      const r = await computeInvoice(cl, c, K.side, { ...b, lines: raw, ref_no: b.ref_no || '-' });
      if (r.party.currency) throw new Bad(`${r.party.name} is kept in ${r.party.currency}; quotations and orders in a foreign currency come later. Raise the sales invoice directly`);
      const links = await checkLinks(cl, c, kind, r.party.id, raw);
      if (REJECTION.has(kind)) {
        const src = kind === 'rejection_in' ? 'delivery challan' : 'goods receipt note';
        const bad = links.findIndex((x: any) => !x); if (bad >= 0) throw new Bad(`Line ${bad + 1}: pick it from a ${src}; a rejection must point to the goods it sends back`);
        if (!str(b.narration, 300)) throw new Bad('Give the reason for the rejection');
      }
      const warn = K.side === 'sales' && kind !== 'quotation' && !REJECTION.has(kind) ? [await creditCheck(cl, c, req, r.party.id, kind === 'delivery_challan' ? r.totals.total : 0, !!b.allow_over_limit),
        await belowListCheck(cl, c, req, r.party.id, b.date, raw, !!b.allow_below_list)].filter(Boolean).join('. ') || null : null;
      let approval = 'approved';
      if (kind === 'purchase_order') {
        const blk = await vendorBlocked(cl, c, r.party.id); if (blk) throw new Bad(`This vendor is blocked (${blk.blocked_reason}). Unblock it in Vendors (VE01) first.`);
        const lim = Number((await cl.query(`select coalesce((select value #>> '{}' from company_setting where company_id = $1 and key = 'pur.po_approval_limit'), '0') v`, [c])).rows[0].v) || 0;
        if (lim > 0 && r.totals.total > lim) approval = 'pending';
      }
      const hold = kind === 'purchase_order' || kind === 'sales_order' ? await approvalRule(cl, c, kind, r.totals.total) : null;
      if (hold) approval = 'pending';
      const number = await nextNumber(cl, c, kind, b.date);
      const doc = { ...r.doc, kind, words: r.doc.words, terms: str(b.terms, 500) || null };
      const d = (await cl.query(`insert into trade_doc (company_id, kind, number, date, party_ledger_id, branch_id, ref_no, ref_date, due_date, approval, approved_by, approved_at, narration, doc, created_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`,
        [c, kind, number, b.date, r.party.id, b.branch_id || null, str(b.ref_no, 40) || null, isDate(b.ref_date) ? b.ref_date : null, b.due_date || null, approval,
          approval === 'approved' && kind === 'purchase_order' ? req.user.id : null, approval === 'approved' && kind === 'purchase_order' ? new Date() : null, str(b.narration, 300) || null, JSON.stringify(doc), req.user.id])).rows[0];
      for (const [i, l] of r.lines.entries()) {
        const ln = links[i];
        await cl.query(`insert into trade_doc_line (doc_id, line_no, item_id, description, godown_id, qty, uqc, factor, rate, discount_pct, taxable, gst_rate, tax, from_doc_id, from_line_no)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`, [d.id, l.line_no, l.item.id, l.description, l.godown, l.qty, l.uqc, l.factor, l.rate, l.disc, l.taxable, l.gst_rate,
          r2(l.cgst + l.sgst + l.igst + l.cess), ln?.doc.id ?? null, ln?.line.line_no ?? null]);
        if (l.godown && MOVES[kind]) {
          const src = raw[i] || {}; const M = MOVES[kind]; const q = r3(l.qty * l.factor);
          // Goods sent back to the supplier leave at the GRN rate, so the GRN's value comes back out of stock.
          const value = kind === 'goods_receipt' ? l.taxable : kind === 'rejection_out' ? -r2(ln!.line.taxable / ln!.line.qty * l.qty) : null;
          await moveStock(cl, { company_id: c, trade_doc_id: d.id, line_no: l.line_no, item_id: l.item.id, godown_id: l.godown, date: b.date, qty: M.out ? -q : q, value,
            kind: M.move, batch_no: src.batch_no, batch_id: src.batch_id, mfg_date: src.mfg_date, expiry_date: src.expiry_date, serials: src.serials }); }
      }
      if (kind === 'delivery_challan' || kind === 'rejection_out') await checkNegative(cl, c, r.lines.filter((l: any) => l.godown).map((l: any) => ({ item_id: l.item.id, godown_id: l.godown })), b.date);
      await audit(cl, req, 'trade_doc', d.id, 'insert', null, { kind, number, total: r.totals.total, approval });
      if (hold) await requestApproval(cl, req, c, { doc_type: kind, doc_table: 'trade_doc', doc_id: d.id, number, amount: r.totals.total, rule: hold, reason: `${kind === 'purchase_order' ? 'Purchase' : 'Sales'} order of ₹${r.totals.total}` });
      await cl.query('commit');
      return { id: d.id, number, total: r.totals.total, approval, warning: warn };
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }));

  app.post('/api/orders/:id/approve', h(async (req) => {
    const c = companyOf(req); if (req.user?.role !== 'owner') throw new Bad('Only the owner can approve purchase orders', 403);
    const d = await load(db, c, req.params.id);
    if (d.approval === 'approved') throw new Bad(`${d.number} is already approved`, 409);
    if (d.status !== 'open') throw new Bad(`${d.number} is ${d.status}`, 409);
    if (d.kind === 'purchase_order') { const blk = await vendorBlocked(db, c, d.party_ledger_id); if (blk) throw new Bad(`This vendor is blocked (${blk.blocked_reason}). Unblock it in Vendors (VE01) or cancel the order.`); }
    await db.query(`update trade_doc set approval = 'approved', approved_by = $2, approved_at = now() where id = $1`, [d.id, req.user.id]);
    await audit(db, req, 'trade_doc', d.id, 'approve', { approval: 'pending' }, { approval: 'approved' });
    await db.query(`update approval_request set status = 'approved', decided_at = now(), steps = steps || $2::jsonb where doc_id = $1 and status = 'pending'`,
      [d.id, JSON.stringify([{ user_id: req.user.id, name: null, decision: 'approve', note: 'Approved on the order', at: new Date().toISOString() }])]);
    return { ok: true };
  }));

  /** Short-close: the rest of the order will not be supplied. */
  app.post('/api/orders/:id/close', h(async (req) => {
    const c = companyOf(req); const d = await load(db, c, req.params.id); mustEdit(req, KINDS[d.kind as DocKind].area as any);
    if (d.status !== 'open') throw new Bad(`${d.number} is already ${d.status}`, 409);
    const reason = str(req.body?.reason, 300); if (!reason) throw new Bad('Give a reason for closing');
    await db.query(`update trade_doc set status = 'closed', narration = trim(coalesce(narration,'') || ' [Closed: ' || $2 || ']') where id = $1`, [d.id, reason]);
    await audit(db, req, 'trade_doc', d.id, 'close', { status: 'open' }, { status: 'closed', reason });
    return { ok: true };
  }));

  app.post('/api/orders/:id/cancel', h(async (req) => {
    const c = companyOf(req); const d = await load(db, c, req.params.id); mustEdit(req, KINDS[d.kind as DocKind].area as any);
    if (d.status === 'cancelled') throw new Bad('Already cancelled', 409);
    if (d.made.length) throw new Bad(`${d.number} is already used in ${d.made.map((m: any) => m.number).join(', ')}; cancel those first`, 409);
    await ewbGuard(db, 'trade_doc_id', d.id, d.number);
    const reason = str(req.body?.reason, 300); if (!reason) throw new Bad('Give a reason for cancelling');
    const cl = await db.connect();
    try {
      await cl.query('begin');
      await cl.query(`update trade_doc set status = 'cancelled', cancel_reason = $2 where id = $1`, [d.id, reason]);
      const ins = (await cl.query('select distinct item_id, godown_id from stock_move where trade_doc_id = $1 and qty > 0', [d.id])).rows;
      await cl.query('delete from stock_move where trade_doc_id = $1', [d.id]);
      await checkNegative(cl, c, ins, d.date);
      // BUG-83: a goods receipt made from a supplier's dispatch notice: cancelling it puts the notice back to "on the way".
      if (d.kind === 'goods_receipt') await cl.query(`update vendor_asn set status = 'sent', grn_id = null where grn_id = $1 and status = 'received'`, [d.id]);
      await audit(cl, req, 'trade_doc', d.id, 'cancel', { status: d.status }, { status: 'cancelled', reason });
      await cl.query('commit');
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
    return { ok: true };
  }));
}
