// AI-11 Blocked-credit checker (section 17(5) CGST Act): input tax credit taken on purchases whose credit is blocked,
// found from item and expense ledger names and HSN/SAC; and a hint for a new item. A person decides; nothing changes here.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, str } from './common.ts';
import { periodOf } from './gst.ts';
import { blockedRule, RULES } from '../lib/blocked.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const POSTED = `v.status = 'posted' and not v.is_optional`;

export async function blockedCredits(db: Db, c: string, from: string, to: string) {
  const out: any[] = [];
  // 1. Item lines of purchase bills with credit taken.
  const lines = (await db.query(`select v.id, v.number, v.ref_no, to_char(v.date,'YYYY-MM-DD') date, p.name party, vi.line_no, i.id item_id, i.name item, vi.description, coalesce(vi.hsn, i.hsn) hsn,
      (vi.cgst + vi.sgst + vi.igst + vi.cess)::float tax
    from voucher_item vi join voucher v on v.id = vi.voucher_id join voucher_type vt on vt.id = v.voucher_type_id join item i on i.id = vi.item_id left join ledger p on p.id = v.party_ledger_id
    where v.company_id = $1 and ${POSTED} and vt.base_type = 'purchase' and v.date between $2 and $3 and vi.itc <> 'blocked' and not vi.rcm and (vi.cgst + vi.sgst + vi.igst + vi.cess) > 0
    order by v.date, v.number, vi.line_no`, [c, from, to])).rows;
  for (const l of lines) { const r = blockedRule(`${l.item} ${l.description || ''}`, l.hsn);
    if (r) out.push({ voucher_id: l.id, number: l.number, bill: l.ref_no, date: l.date, party: l.party, what: l.item, item_id: l.item_id, hsn: l.hsn, tax: r2(l.tax), rule: r.code, sec: r.sec, title: r.title, except: r.except, fix: r.fix }); }
  // 2. Vouchers that debit an expense or fixed-asset ledger and take input tax in the same entry.
  const vs = (await db.query(`select v.id, v.number, v.ref_no, to_char(v.date,'YYYY-MM-DD') date, p.name party, l.name ledger, vl.dr::float amount,
      (select coalesce(sum(t.dr - t.cr), 0) from voucher_line t join ledger tl on tl.id = t.ledger_id where t.voucher_id = v.id and tl.system_code in ('cgst_in','sgst_in','igst_in','cess_in'))::float tax
    from voucher v join voucher_line vl on vl.voucher_id = v.id join ledger l on l.id = vl.ledger_id join account_group g on g.id = l.group_id left join ledger p on p.id = v.party_ledger_id
    where v.company_id = $1 and ${POSTED} and v.date between $2 and $3 and vl.dr > 0 and (g.nature = 'E' or g.schedule3 = 'nca.ppe') and coalesce(g.schedule3, '') <> 'pl.purchases'
      and not exists (select 1 from voucher_item vi where vi.voucher_id = v.id)
    order by v.date, v.number`, [c, from, to])).rows;
  for (const v of vs) { if (v.tax <= 0.004) continue; const r = blockedRule(v.ledger);
    if (r && !out.some(o => o.voucher_id === v.id)) out.push({ voucher_id: v.id, number: v.number, bill: v.ref_no, date: v.date, party: v.party, what: v.ledger, hsn: null, tax: r2(v.tax), rule: r.code, sec: r.sec, title: r.title, except: r.except, fix: r.fix }); }
  return out;
}

export function registerBlocked(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/itc/blocked', h(async (req) => { const p = periodOf(req.query); const rows = await blockedCredits(db, companyOf(req), p.from, p.to);
    return { from: p.from, to: p.to, rows, tax: r2(rows.reduce((a, r) => a + r.tax, 0)) }; }));
  /** For a new or edited item: is its credit blocked? */
  app.get('/api/itc/blocked-hint', h(async (req) => { companyOf(req); const r = blockedRule(str(req.query?.name, 120), str(req.query?.hsn, 8) || null);
    return r ? { rule: r.code, sec: r.sec, title: r.title, except: r.except } : null; }));
  app.get('/api/itc/blocked-rules', h(async () => RULES.map(({ words, hsn, ...r }) => r)));
}
