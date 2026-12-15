// PRN-06 Voucher print (VP01): receipt, payment, journal and contra vouchers as a printed voucher with our name, the
// party, the amount in figures and words, the cheque or UPI details and signature boxes. A receipt for a customer's money
// is the usual "money receipt"; a payment voucher is signed by whoever is paid.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, h } from './common.ts';
import { inWords } from '../lib/words.ts';
import { supplier } from './invoices.ts';
import { templateFor } from './printtemplates.ts';

const TITLE: Record<string, string> = { receipt: 'Receipt Voucher', payment: 'Payment Voucher', journal: 'Journal Voucher', contra: 'Contra Voucher', creditnote: 'Credit Note', debitnote: 'Debit Note' };

export async function voucherPrint(db: pg.Pool | pg.PoolClient, c: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Bad('No such voucher', 404);
  const v = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.status, v.narration, v.ref_no, to_char(v.ref_date,'YYYY-MM-DD') ref_date, v.branch_id, v.doc is not null has_doc,
      vt.base_type kind, vt.name type_name, u.name made_by
    from voucher v join voucher_type vt on vt.id = v.voucher_type_id left join app_user u on u.id = v.created_by where v.id = $1 and v.company_id = $2`, [id, c])).rows[0];
  if (!v) throw new Bad('No such voucher', 404);
  const lines = (await db.query(`select vl.line_no, l.id ledger_id, l.name ledger, l.gstin, l.contact, vl.dr::float dr, vl.cr::float cr, vl.narration,
      (select g.code from account_group g where g.id = l.group_id) gcode,
      exists (with recursive up(id, parent_id, code) as (select g.id, g.parent_id, g.code from account_group g where g.id = l.group_id
        union all select p.id, p.parent_id, p.code from up join account_group p on p.id = up.parent_id) select 1 from up where up.code in ('bank','cash','bod')) money,
      coalesce((select json_agg(json_build_object('ref_type', b.ref_type, 'bill', b.bill_name, 'amount', b.amount::float) order by b.bill_name) from bill_ref b where b.voucher_line_id = vl.id), '[]') bills,
      (select row_to_json(bi) from (select mode, instrument_no, to_char(instrument_date,'YYYY-MM-DD') instrument_date, favouring from bank_instrument where voucher_line_id = vl.id) bi) instrument
    from voucher_line vl join ledger l on l.id = vl.ledger_id where vl.voucher_id = $1 order by vl.line_no`, [id])).rows;
  const total = Math.round(lines.reduce((a: number, l: any) => a + l.dr, 0) * 100) / 100;
  // The party is the other side of the cash or bank line: who paid us (receipt) or whom we paid (payment).
  const partyLines = v.kind === 'receipt' ? lines.filter((l: any) => l.cr > 0 && !l.money) : v.kind === 'payment' ? lines.filter((l: any) => l.dr > 0 && !l.money) : [];
  const money = lines.filter((l: any) => l.money && (v.kind === 'receipt' ? l.dr > 0 : v.kind === 'payment' ? l.cr > 0 : false));
  const amount = v.kind === 'receipt' || v.kind === 'payment' ? Math.round(money.reduce((a: number, l: any) => a + (l.dr || l.cr), 0) * 100) / 100 || total : total;
  const p = partyLines[0]; const pc = p?.contact || {};
  const us = await supplier(db, c, v.branch_id, v.date);
  const sn = (await db.query(`select name from state where code = $1`, [us.state])).rows[0]?.name || null;
  const tpl = await templateFor(db, c, null);
  return { ...v, title: TITLE[v.kind] || v.type_name, lines, total, amount, words: inWords(amount), us: { ...us, state_name: sn },
    party: p ? { id: p.ledger_id, name: p.ledger, gstin: p.gstin, email: pc.email || null, address: [pc.address, pc.city, pc.pin].filter(Boolean).join(', ') || null, phone: pc.phone || null } : null,
    instrument: money.map((l: any) => l.instrument).find(Boolean) || null, via: money.map((l: any) => l.ledger),
    template: { id: tpl.id, layout: tpl.layout, has_logo: !!tpl.logo, has_signature: !!tpl.signature } };
}

export function registerVoucherPrint(app: FastifyInstance, db: pg.Pool) {
  app.get('/api/vouchers/:id/print', h(async (req) => voucherPrint(db, companyOf(req), req.params.id)));
}
