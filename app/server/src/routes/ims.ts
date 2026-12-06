// GST-03 IMS (Invoice Management System): for each supplier bill and note reported to the portal (from the uploaded GSTR-2B),
// the buyer accepts, rejects or keeps it pending. Numera suggests an action from the match with the books; saved actions
// are kept and exported for the portal. No action means deemed accepted.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { match2b, normNo } from './gst.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
export const imsKey = (kind: string, ctin: string, no: string) => `${kind}|${ctin}|${normNo(no)}`;
const ACTIONS = ['accept', 'reject', 'pending'];

export async function ims(db: Db, c: string, q: any) {
  const m = await match2b(db, c, q);
  const saved = new Map((await db.query(`select doc_key, action, reason, to_char(updated_at,'YYYY-MM-DD HH24:MI') at from ims_action where company_id = $1 and gstin = $2`, [c, m.gstin])).rows.map((r: any) => [r.doc_key, r]));
  const rows = m.rows.filter((r: any) => r.two).map((r: any) => {
    const d = r.two; const key = imsKey(d.kind, d.ctin, d.no);
    const suggest = r.status === 'Matched' ? { action: 'accept', why: 'Matches your bill' }
      : r.status === 'Mismatch' ? { action: 'pending', why: 'Check with the supplier: ' + r.why.join('; ') }
      : { action: 'pending', why: 'Not in your books: reject if you did not receive it, keep pending if the bill is still to come' };
    const s: any = saved.get(key);
    return { key, kind: d.kind, ctin: d.ctin, supplier: d.trdnm || r.book?.party || '', no: d.no, date: d.date, val: d.val, txval: d.txval, tax: r2(d.iamt + d.camt + d.samt + d.csamt),
      status: r.status, book: r.book ? { id: r.book.id, number: r.book.number } : null, suggest, action: s?.action ?? null, reason: s?.reason ?? null, at: s?.at ?? null };
  });
  const effective = (x: any) => x.action ?? 'accept';    // the portal treats no action as accepted
  const credit = (pick: (x: any) => boolean) => r2(rows.filter(pick).reduce((s: number, x: any) => s + (x.kind === 'supplier_credit' ? -1 : 1) * x.tax, 0));
  return { gstin: m.gstin, period: m.period, uploaded: m.uploaded, rows,
    counts: { all: rows.length, accept: rows.filter(x => x.action === 'accept').length, reject: rows.filter(x => x.action === 'reject').length, pending: rows.filter(x => x.action === 'pending').length, none: rows.filter(x => !x.action).length },
    itc: { accepted: credit(x => effective(x) === 'accept'), rejected: credit(x => x.action === 'reject'), pending: credit(x => x.action === 'pending') } };
}

export function registerIms(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/gst/ims', h(async (req) => ims(db, companyOf(req), req.query)));
  app.post('/api/gst/ims', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const cur = await ims(db, c, b); const byKey = new Map(cur.rows.map((r: any) => [r.key, r]));
    const list: any[] = Array.isArray(b.actions) ? b.actions : []; if (!list.length) throw new Bad('Choose an action for at least one document');
    for (const a of list) {
      const r: any = byKey.get(a?.key); if (!r) throw new Bad('That document is not in this month’s supplier records');
      if (a.action !== null && !ACTIONS.includes(a.action)) throw new Bad('Action is accept, reject or pending');
      const reason = str(a.reason, 200) || null;
      if (a.action === 'reject' && !reason) throw new Bad(`Give the reason for rejecting ${r.no} of ${r.supplier || r.ctin}`);
      if (a.action === null) await db.query(`delete from ims_action where company_id = $1 and gstin = $2 and doc_key = $3`, [c, cur.gstin, r.key]);
      else await db.query(`insert into ims_action (company_id, gstin, doc_key, period, action, reason, updated_by) values ($1,$2,$3,$4,$5,$6,$7)
        on conflict (company_id, gstin, doc_key) do update set action = excluded.action, reason = excluded.reason, period = excluded.period, updated_by = excluded.updated_by, updated_at = now()`,
        [c, cur.gstin, r.key, cur.period, a.action, reason, req.user.id]);
      await audit(db, req, 'ims_action', c, 'update', { key: r.key, action: r.action }, { key: r.key, action: a.action, reason });
    }
    return ims(db, c, b);
  }));
}
