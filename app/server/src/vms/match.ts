// VMS-04 Three-way match: each purchase bill line is matched to its PO line (directly, or through the GRN it came from) and
// to what was received on GRNs. Rate above the PO, more billed than ordered, or more billed than received is an exception,
// and (by setting) puts the bill on payment hold. A payment against a held bill is refused in vouchers.ts checkVoucher.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str } from '../routes/common.ts';

type Db = { query: (sql: string, args?: any[]) => Promise<any> };
const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;

export type MatchSet = { qty_tol_pct: number; rate_tol_pct: number; amount_tol: number; need_grn: boolean; auto_hold: boolean };
export const DEFAULT_MATCH: MatchSet = { qty_tol_pct: 0, rate_tol_pct: 0, amount_tol: 1, need_grn: true, auto_hold: true };
export type MatchLine = { line_no: number; item: string; qty: number; rate: number; discount_pct: number; taxable: number;
  po: null | { number: string; line_no: number; ordered: number; rate: number; discount_pct: number; received: number; billed: number } };
export type Issue = { line_no: number; key: 'rate' | 'over_po' | 'not_received'; text: string; amount: number };

/** Matches bill lines to their PO and GRN. billed = bills on that PO line up to this one (by date, then entry), this one included. */
export function matchLines(s: MatchSet, lines: MatchLine[]): { result: 'matched' | 'exception' | 'no_po'; issues: Issue[]; at_risk: number } {
  const issues: Issue[] = [];
  if (!lines.some(l => l.po)) return { result: 'no_po', issues, at_risk: 0 };
  for (const l of lines) { if (!l.po) continue; const p = l.po;
    const eff = l.rate * (1 - l.discount_pct / 100), poEff = p.rate * (1 - p.discount_pct / 100);
    const extra = r2(l.taxable - l.qty * poEff);
    if (eff > poEff * (1 + s.rate_tol_pct / 100) + 0.00005 && extra > s.amount_tol)
      issues.push({ line_no: l.line_no, key: 'rate', amount: extra, text: `Line ${l.line_no} (${l.item}): billed at ₹${r2(eff)}, PO ${p.number} rate is ₹${r2(poEff)}: ₹${extra} more` });
    const room = (q: number) => q * (1 + s.qty_tol_pct / 100) + 0.0005;
    if (p.billed > room(p.ordered)) issues.push({ line_no: l.line_no, key: 'over_po', amount: r2(Math.min(l.qty, p.billed - p.ordered) * eff),
      text: `Line ${l.line_no} (${l.item}): ${r3(p.billed)} billed up to this bill, only ${p.ordered} ordered on ${p.number}` });
    if (s.need_grn && p.billed > room(p.received)) issues.push({ line_no: l.line_no, key: 'not_received', amount: r2(Math.min(l.qty, p.billed - p.received) * eff),
      text: `Line ${l.line_no} (${l.item}): ${r3(p.billed)} billed up to this bill, ${p.received} received on GRNs of ${p.number}` });
  }
  return { result: issues.length ? 'exception' : 'matched', issues, at_risk: r2(issues.reduce((a, x) => a + x.amount, 0)) };
}

export async function matchSettings(db: Db, c: string): Promise<MatchSet> {
  const r = (await db.query(`select qty_tol_pct::float, rate_tol_pct::float, amount_tol::float, need_grn, auto_hold from vms_match_setting where company_id = $1`, [c])).rows[0];
  return r ?? { ...DEFAULT_MATCH };
}

/** Bill lines with their PO line, received and billed quantities. */
async function billLines(db: Db, voucherId: string): Promise<MatchLine[]> {
  const rows = (await db.query(`select vi.line_no, coalesce(vi.description, i.name) item, vi.qty::float qty, vi.rate::float rate, vi.discount_pct::float discount_pct, vi.taxable::float taxable,
      case when d.kind = 'purchase_order' then d.id when d.kind = 'goods_receipt' and pd.kind = 'purchase_order' then pd.id end po_id,
      case when d.kind = 'purchase_order' then vi.from_line_no when d.kind = 'goods_receipt' and pd.kind = 'purchase_order' then gl.from_line_no end po_line
    from voucher_item vi join item i on i.id = vi.item_id left join trade_doc d on d.id = vi.from_doc_id
      left join trade_doc_line gl on gl.doc_id = vi.from_doc_id and gl.line_no = vi.from_line_no and d.kind = 'goods_receipt'
      left join trade_doc pd on pd.id = gl.from_doc_id
    where vi.voucher_id = $1 order by vi.line_no`, [voucherId])).rows;
  const out: MatchLine[] = []; const cache = new Map<string, any>();
  for (const r of rows) {
    let po = null;
    if (r.po_id && r.po_line) { const k = `${r.po_id}:${r.po_line}`;
      if (!cache.has(k)) cache.set(k, (await db.query(`with g as (select gl.doc_id, gl.line_no, gl.qty from trade_doc_line gl join trade_doc gd on gd.id = gl.doc_id
            where gl.from_doc_id = $1 and gl.from_line_no = $2 and gd.kind = 'goods_receipt' and gd.status <> 'cancelled')
          select d.number, l.line_no, l.qty::float ordered, l.rate::float rate, l.discount_pct::float discount_pct, (select coalesce(sum(qty), 0)::float from g) received,
            (select coalesce(sum(vi.qty), 0)::float from voucher_item vi join voucher v on v.id = vi.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
              where v.status <> 'cancelled' and vt.base_type = 'purchase' and (v.date, v.created_at) <= (me.date, me.created_at) and ((vi.from_doc_id = $1 and vi.from_line_no = $2) or exists (select 1 from g where g.doc_id = vi.from_doc_id and g.line_no = vi.from_line_no))) billed
          from trade_doc_line l join trade_doc d on d.id = l.doc_id, (select date, created_at from voucher where id = $3) me where l.doc_id = $1 and l.line_no = $2`, [r.po_id, r.po_line, voucherId])).rows[0] ?? null);
      po = cache.get(k); }
    out.push({ line_no: r.line_no, item: r.item, qty: r.qty, rate: r.rate, discount_pct: r.discount_pct, taxable: r.taxable, po });
  }
  return out;
}

/** Matches one purchase bill (again if it changed since), saves the result, and holds it for payment when the setting says so. */
export async function matchBill(db: Db, c: string, voucherId: string, force = false) {
  const v = (await db.query(`select v.id, v.party_ledger_id, v.status, v.updated_at, m.checked_at, m.result from voucher v join voucher_type vt on vt.id = v.voucher_type_id
    left join vms_bill_match m on m.voucher_id = v.id where v.id = $1 and v.company_id = $2 and vt.base_type = 'purchase'`, [voucherId, c])).rows[0];
  if (!v || v.status !== 'posted') return null;
  // exceptions are matched again each time: a GRN entered later can clear them
  if (!force && v.checked_at && v.checked_at >= v.updated_at && v.result !== 'exception') return (await db.query(`select result, lines, issues from vms_bill_match where voucher_id = $1`, [voucherId])).rows[0];
  const s = await matchSettings(db, c); const lines = await billLines(db, voucherId); const m = matchLines(s, lines);
  await db.query(`insert into vms_bill_match (voucher_id, company_id, ledger_id, result, lines, issues, checked_at) values ($1,$2,$3,$4,$5,$6, greatest(now(), $7::timestamptz))
    on conflict (voucher_id) do update set result = excluded.result, lines = excluded.lines, issues = excluded.issues, checked_at = excluded.checked_at`,
    [voucherId, c, v.party_ledger_id, m.result, JSON.stringify(lines), JSON.stringify(m.issues), v.updated_at]);
  if (m.result === 'exception' && s.auto_hold) {
    // a release by a person stays released until the bill is changed
    const had = (await db.query(`select 1 from vms_payment_hold where voucher_id = $1 and source = 'match' and (status = 'held' or (released_by is not null and released_at >= $2))`, [voucherId, v.updated_at])).rowCount;
    if (!had) await db.query(`insert into vms_payment_hold (company_id, voucher_id, ledger_id, source, reason) values ($1,$2,$3,'match',$4) on conflict do nothing`,
      [c, voucherId, v.party_ledger_id, m.issues.map(x => x.text).join('; ').slice(0, 1000)]);
  }
  if (m.result !== 'exception') await db.query(`update vms_payment_hold set status = 'released', released_at = now(), release_note = 'Matched now: the goods were received or the bill was corrected' where voucher_id = $1 and source = 'match' and status = 'held'`, [voucherId]);
  return { result: m.result, lines, issues: m.issues };
}

/** For a payment: refuses one that settles a bill on hold. lines: the payment's debit lines with their bill references. */
export async function paymentHolds(db: Db, c: string, lines: { ledger_id: string; bills?: { ref_type: string; bill_name: string }[] }[]) {
  for (const l of lines) for (const b of (l.bills ?? []).filter(b => b.ref_type === 'against' && b.bill_name)) {
    const bills = (await db.query(`select distinct v.id, v.number from bill_ref br join voucher_line vl on vl.id = br.voucher_line_id join voucher v on v.id = vl.voucher_id join voucher_type vt on vt.id = v.voucher_type_id
      where v.company_id = $1 and vl.ledger_id = $2 and br.ref_type = 'new' and br.bill_name = $3 and vt.base_type = 'purchase' and v.status = 'posted'`, [c, l.ledger_id, b.bill_name])).rows;
    for (const x of bills) { await matchBill(db, c, x.id);
      const hold = (await db.query(`select reason from vms_payment_hold where voucher_id = $1 and status = 'held'`, [x.id])).rows[0];
      if (hold) return `Bill ${b.bill_name} (${x.number}) is on payment hold: ${hold.reason}. Release it in Payment Holds (VPH1) first`; }
  }
  return null;
}

export function registerVmsMatch(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/vms/match/settings', h(async (req) => matchSettings(db, companyOf(req))));
  app.put('/api/vms/match/settings', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {};
    const pct = (x: any, k: string) => { const n = Number(x); if (!(n >= 0 && n <= 50)) throw new Bad(`${k} must be between 0 and 50%`); return n; };
    const s = { qty_tol_pct: pct(b.qty_tol_pct ?? 0, 'Quantity tolerance'), rate_tol_pct: pct(b.rate_tol_pct ?? 0, 'Rate tolerance'), amount_tol: Math.max(0, Number(b.amount_tol) || 0), need_grn: b.need_grn !== false, auto_hold: b.auto_hold !== false };
    const old = await matchSettings(db, c);
    await db.query(`insert into vms_match_setting (company_id, qty_tol_pct, rate_tol_pct, amount_tol, need_grn, auto_hold) values ($1,$2,$3,$4,$5,$6)
      on conflict (company_id) do update set qty_tol_pct = $2, rate_tol_pct = $3, amount_tol = $4, need_grn = $5, auto_hold = $6, updated_at = now()`, [c, s.qty_tol_pct, s.rate_tol_pct, s.amount_tol, s.need_grn, s.auto_hold]);
    await db.query(`delete from vms_bill_match where company_id = $1`, [c]);   // match again with the new tolerances
    await audit(db, req, 'vms_match_setting', c, 'update', old, s); return s; }));

  /** Purchase bills of a period with their match. Bills not matched yet (or changed) are matched now. */
  app.get('/api/vms/match', h(async (req) => { const c = companyOf(req); const q: any = req.query || {};
    const from = /^\d{4}-\d{2}-\d{2}$/.test(q.from) ? q.from : null, to = /^\d{4}-\d{2}-\d{2}$/.test(q.to) ? q.to : null;
    const bills = (await db.query(`select v.id from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join vms_bill_match m on m.voucher_id = v.id
      where v.company_id = $1 and vt.base_type = 'purchase' and v.status = 'posted' and ($2::date is null or v.date >= $2) and ($3::date is null or v.date <= $3)
        and (m.voucher_id is null or m.checked_at < v.updated_at or m.result = 'exception') order by v.date limit 500`, [c, from, to])).rows;
    for (const b of bills) await matchBill(db, c, b.id);
    const rows = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.ref_no, l.name supplier, v.party_ledger_id ledger_id, m.result, m.issues, m.lines,
        (select sum(vl.cr)::float from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id) total,
        h.id hold_id, h.status hold, h.reason hold_reason
      from vms_bill_match m join voucher v on v.id = m.voucher_id left join ledger l on l.id = v.party_ledger_id
        left join lateral (select id, status, reason from vms_payment_hold x where x.voucher_id = v.id order by x.held_at desc limit 1) h on true
      where m.company_id = $1 and v.status = 'posted' and ($2::date is null or v.date >= $2) and ($3::date is null or v.date <= $3) order by v.date desc, v.number desc limit 500`, [c, from, to])).rows;
    const n = (r: string) => rows.filter(x => x.result === r).length;
    return { bills: rows.map(r => ({ ...r, at_risk: r2(r.issues.reduce((a: number, x: any) => a + x.amount, 0)), po_lines: r.lines.filter((x: any) => x.po).length, lines: undefined })),
      counts: { matched: n('matched'), exception: n('exception'), no_po: n('no_po'), held: rows.filter(x => x.hold === 'held').length, at_risk: r2(rows.filter(x => x.hold === 'held').reduce((a, x) => a + (x.total ?? 0), 0)) } }; }));
  app.get('/api/vms/match/:id', h(async (req) => { const c = companyOf(req); const id = (req.params as any).id; if (!/^[0-9a-f-]{36}$/.test(id)) throw new Bad('No purchase bill like that', 404);
    const m = await matchBill(db, c, id); if (!m) throw new Bad('No posted purchase bill like that', 404);
    const v = (await db.query(`select v.number, to_char(v.date,'YYYY-MM-DD') date, v.ref_no, l.name supplier from voucher v left join ledger l on l.id = v.party_ledger_id where v.id = $1`, [id])).rows[0];
    const holds = (await db.query(`select h.id, h.source, h.reason, h.status, to_char(h.held_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') held_at, a.name held_by, to_char(h.released_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') released_at, b.name released_by, h.release_note
      from vms_payment_hold h left join app_user a on a.id = h.held_by left join app_user b on b.id = h.released_by where h.voucher_id = $1 order by h.held_at desc`, [id])).rows;
    return { id, ...v, ...m, holds }; }));

  app.get('/api/vms/holds', h(async (req) => { const c = companyOf(req); const st = (req.query as any)?.status === 'released' ? 'released' : 'held';
    return (await db.query(`select h.id, h.voucher_id, v.number bill, v.ref_no, to_char(v.date,'YYYY-MM-DD') bill_date, l.name supplier, h.source, h.reason, h.status,
        (select sum(vl.cr)::float from voucher_line vl where vl.voucher_id = v.id and vl.ledger_id = v.party_ledger_id) total,
        to_char(h.held_at at time zone 'Asia/Kolkata','YYYY-MM-DD') held_on, a.name held_by, to_char(h.released_at at time zone 'Asia/Kolkata','YYYY-MM-DD') released_on, b.name released_by, h.release_note
      from vms_payment_hold h join voucher v on v.id = h.voucher_id left join ledger l on l.id = h.ledger_id left join app_user a on a.id = h.held_by left join app_user b on b.id = h.released_by
      where h.company_id = $1 and h.status = $2 order by h.held_at desc limit 300`, [c, st])).rows; }));
  app.post('/api/vms/holds', h(async (req) => { mustEdit(req, 'pur'); const c = companyOf(req); const b: any = req.body || {};
    const reason = str(b.reason, 500); if (!reason) throw new Bad('Give the reason for the hold');
    const v = (await db.query(`select v.id, v.party_ledger_id, v.number from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.id::text = $1 and v.company_id = $2 and vt.base_type = 'purchase' and v.status = 'posted'`, [String(b.voucher_id ?? ''), c])).rows[0];
    if (!v) throw new Bad('Choose a posted purchase bill');
    const r = await db.query(`insert into vms_payment_hold (company_id, voucher_id, ledger_id, source, reason, held_by) values ($1,$2,$3,'manual',$4,$5) on conflict do nothing returning id`, [c, v.id, v.party_ledger_id, reason, req.user?.id ?? null]);
    if (!r.rowCount) throw new Bad(`${v.number} is already on hold`, 409);
    await audit(db, req, 'vms_payment_hold', r.rows[0].id, 'insert', null, { bill: v.number, reason }); return { id: r.rows[0].id }; }));
  app.post('/api/vms/holds/:id/release', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const id = (req.params as any).id;
    const note = str((req.body as any)?.note, 500); if (!note) throw new Bad('Say why the bill can be paid (for example: debit note raised, rate agreed)');
    const x = (await db.query(`select h.*, v.number from vms_payment_hold h join voucher v on v.id = h.voucher_id where h.id::text = $1 and h.company_id = $2`, [id, c])).rows[0];
    if (!x) throw new Bad('No hold like that', 404); if (x.status !== 'held') throw new Bad(`${x.number} is not on hold`, 409);
    if (x.source === 'manual' && x.held_by && x.held_by === req.user?.id) throw new Bad('The person who put the hold cannot release it: ask another owner or accountant', 403);
    await db.query(`update vms_payment_hold set status = 'released', released_by = $2, released_at = now(), release_note = $3 where id = $1`, [x.id, req.user?.id ?? null, note]);
    await audit(db, req, 'vms_payment_hold', x.id, 'update', { status: 'held' }, { status: 'released', note }); return { ok: true }; }));
}
