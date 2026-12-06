// AI-05 Bank suggestions: suggested ledgers for statement lines not in the books, and posting a line in one step
// (the receipt, payment or contra entry is made through the normal voucher route, then matched to the line).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, h, str } from './common.ts';
import { suggest } from '../lib/banksuggest.ts';

export function registerBankSuggest(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, method: 'GET' | 'POST', url: string, payload?: any) => {
    const r = await app.inject({ method, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const body = JSON.parse(r.body || '{}'); if (r.statusCode !== 200) throw new Bad(body.error || 'Could not save', r.statusCode); return body;
  };
  const unmatched = (c: string, bankId: string) => db.query(`select s.id, to_char(s.txn_date,'YYYY-MM-DD') date, s.description, s.ref, s.withdrawal::float withdrawal, s.deposit::float deposit
    from bank_statement_line s where s.company_id = $1 and s.ledger_id = $2 and s.matched_line_id is null order by s.txn_date`, [c, bankId]).then(r => r.rows);

  app.get('/api/bank/:id/suggest', h(async (req) => {
    const c = companyOf(req);
    if (!(await db.query('select 1 from ledger where id = $1 and company_id = $2', [req.params.id, c])).rowCount) throw new Bad('Choose a bank ledger', 404);
    // Lines that an entry already in the books could match are left to matching, not suggested.
    const lines = (await unmatched(c, req.params.id));
    const open = (await db.query(`select vl.dr::float dr, vl.cr::float cr, to_char(v.date,'YYYY-MM-DD') date from voucher_line vl join voucher v on v.id = vl.voucher_id
      where v.company_id = $1 and vl.ledger_id = $2 and v.status = 'posted' and not v.is_optional and vl.bank_date is null`, [c, req.params.id])).rows;
    const free = lines.filter((s: any) => !open.some((o: any) => (s.deposit ? o.dr === s.deposit : o.cr === s.withdrawal) && o.date <= s.date));
    return { rows: await suggest(db, c, req.params.id, free) };
  }));

  app.post('/api/bank/statement/:sid/post', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const b = req.body || {};
    const s = (await db.query(`select id, ledger_id, to_char(txn_date,'YYYY-MM-DD') date, description, ref, withdrawal::float w, deposit::float d, matched_line_id from bank_statement_line where id = $1 and company_id = $2`, [req.params.sid, c])).rows[0];
    if (!s) throw new Bad('No such statement line', 404);
    if (s.matched_line_id) throw new Bad('This statement line is already matched', 409);
    let ledgerId = str(b.ledger_id, 40);
    if (!ledgerId && b.create?.name) {
      const g = (await db.query('select id from account_group where company_id = $1 and code = $2', [c, str(b.create.group, 10)])).rows[0];
      if (!g) throw new Bad('Unknown group for the new ledger');
      const ex = (await db.query('select id from ledger where company_id = $1 and lower(name) = lower($2)', [c, str(b.create.name, 100)])).rows[0];
      ledgerId = ex ? ex.id : (await call(req, 'POST', '/api/ledgers', { name: str(b.create.name, 100), group_id: g.id })).id;
    }
    if (!ledgerId) throw new Bad('Choose the ledger to post to');
    const l = (await db.query(`select l.id, l.name, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $1 and l.company_id = $2`, [ledgerId, c])).rows[0];
    if (!l) throw new Bad('Choose a ledger of this company');
    if (l.id === s.ledger_id) throw new Bad('Choose a ledger other than the bank itself');
    const dep = s.d > 0, amt = dep ? s.d : s.w;
    const type = ['cash', 'bank', 'bod'].includes(l.code) ? 'contra' : dep ? 'receipt' : 'payment';
    const bill = str(b.bill, 40);
    const other: any = { ledger_id: l.id, [dep ? 'cr' : 'dr']: amt }; if (bill) other.bills = [{ ref_type: 'against', bill_name: bill, amount: amt }];
    const v = await call(req, 'POST', '/api/vouchers', { type, date: s.date, ref_no: s.ref || undefined, narration: str(b.narration, 200) || s.description,
      lines: [{ ledger_id: s.ledger_id, [dep ? 'dr' : 'cr']: amt }, other] });
    const vl = (await db.query('select id from voucher_line where voucher_id = $1 and ledger_id = $2 order by line_no limit 1', [v.id, s.ledger_id])).rows[0];
    await db.query('update voucher_line set bank_date = $2 where id = $1', [vl.id, s.date]);
    await db.query('update bank_statement_line set matched_line_id = $2 where id = $1', [s.id, vl.id]);
    return { voucher_id: v.id, number: v.number, type, ledger: l.name };
  }));
}
