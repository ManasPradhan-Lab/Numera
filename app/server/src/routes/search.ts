// PLT-15 Global search: one box finds screens (in the browser) and here ledgers, items, vouchers and invoices,
// orders and challans, and GST notices, by name, alias, code, GSTIN, PAN, HSN, number, bill number or amount.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { companyOf, h, str } from './common.ts';

export async function search(db: pg.Pool | pg.PoolClient, c: string, raw: unknown) {
  const q = str(raw, 60); if (q.length < 2) return { q, ledgers: [], items: [], vouchers: [], docs: [], notices: [] };
  const like = '%' + q.replace(/[\\%_]/g, m => '\\' + m) + '%';
  const amount = /^\d+(\.\d{1,2})?$/.test(q.replace(/,/g, '')) ? Number(q.replace(/,/g, '')) : null;
  const [ledgers, items, vouchers, docs, notices] = await Promise.all([
    db.query(`select l.id, l.name, g.name grp, l.gstin, l.pan from ledger l left join account_group g on g.id = l.group_id
      where l.company_id = $1 and (l.name ilike $2 or l.alias ilike $2 or l.gstin ilike $2 or l.pan ilike $2) order by (l.name ilike $3) desc, l.name limit 6`, [c, like, q + '%']),
    db.query(`select id, name, code, hsn, is_service from item where company_id = $1 and (name ilike $2 or code ilike $2 or hsn ilike $3) order by (name ilike $3) desc, name limit 6`, [c, like, q + '%']),
    db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, vt.base_type, vt.name vtype, v.ref_no, p.name party, v.status, v.doc is not null has_doc,
        coalesce((v.doc #>> '{totals,total}')::numeric, (select sum(vl.dr) from voucher_line vl where vl.voucher_id = v.id))::float total
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id
      where v.company_id = $1 and (v.number ilike $2 or v.ref_no ilike $2 or ($3::numeric is not null and (v.doc #>> '{totals,total}')::numeric = $3::numeric)
        or ($3::numeric is not null and v.doc is null and exists (select 1 from voucher_line vl where vl.voucher_id = v.id and vl.dr = $3::numeric)))
      order by v.date desc, v.number desc limit 8`, [c, like, amount]),
    db.query(`select d.id, d.number, d.kind, to_char(d.date,'YYYY-MM-DD') date, p.name party, d.status from trade_doc d left join ledger p on p.id = d.party_ledger_id
      where d.company_id = $1 and d.number ilike $2 order by d.date desc limit 6`, [c, like]),
    db.query(`select id, form, ref_no, subject, status from gst_notice where company_id = $1 and (ref_no ilike $2 or subject ilike $2 or form ilike $2) order by issued_on desc limit 4`, [c, like]),
  ]);
  return { q, ledgers: ledgers.rows, items: items.rows, vouchers: vouchers.rows, docs: docs.rows, notices: notices.rows };
}

export function registerSearch(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/search', h(async (req) => search(db, companyOf(req), (req.query as any)?.q)));
}
