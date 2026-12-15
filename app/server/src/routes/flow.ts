// FLW-01..05 Day-to-day flow (research against Tally, Zoho, Busy, Odoo, Dec 2026).
// FLW-04 Bill to / Ship to: delivery addresses on a customer or supplier, picked on quotations, orders, challans and invoices.
// FLW-03 Voucher print: receipt, payment advice, journal and contra vouchers on paper, with the bills settled and the cheque or UTR.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { gstinProblem } from '../../../shared/gstin.ts';
import { inWords } from '../lib/words.ts';

const PIN = /^[1-9][0-9]{5}$/;
const COLS = `a.id, a.label, a.name, a.gstin, a.line1, a.line2, a.city, a.pin, a.state_code, s.name state_name, a.phone, a.is_default`;

/** The delivery address to copy onto a document, or null. Refused when it belongs to another party. */
export async function shipToOf(db: pg.Pool | pg.PoolClient, c: string, partyId: string, id: unknown) {
  if (!id) return null;
  const a = (await db.query(`select ${COLS}, a.ledger_id, l.name party_name from party_address a join state s on s.code = a.state_code join ledger l on l.id = a.ledger_id
    where a.id::text = $1 and a.company_id = $2 and a.active`, [String(id), c])).rows[0];
  if (!a) throw new Bad('Choose a delivery address of this party');
  if (a.ledger_id !== partyId) throw new Bad(`${a.label} is a delivery address of ${a.party_name}, not of this party`);
  return { id: a.id, label: a.label, name: a.name || a.party_name, gstin: a.gstin || null, address: [a.line1, a.line2].filter(Boolean).join(', '), line1: a.line1, line2: a.line2 || null,
    city: a.city, pin: a.pin, state: a.state_code, state_name: a.state_name, phone: a.phone || null };
}

function clean(b: any) {
  const label = str(b?.label, 60); if (!label) throw new Bad('Give the address a short name, e.g. "Pune site"');
  const line1 = str(b?.line1, 120), city = str(b?.city, 60), pin = str(b?.pin, 6), state_code = str(b?.state_code, 2);
  if (!line1) throw new Bad('Enter address line 1'); if (!city) throw new Bad('Enter the city'); if (!PIN.test(pin)) throw new Bad('PIN code has 6 digits, not starting with 0');
  const gstin = str(b?.gstin, 15).toUpperCase() || null;
  if (gstin) { const p = gstinProblem(gstin); if (p) throw new Bad('Consignee GSTIN: ' + p); if (gstin.slice(0, 2) !== state_code) throw new Bad(`GSTIN ${gstin} is of state ${gstin.slice(0, 2)}, but the address is in state ${state_code}`); }
  return { label, name: str(b?.name, 120) || null, gstin, line1, line2: str(b?.line2, 120) || null, city, pin, state_code, phone: str(b?.phone, 20) || null, is_default: !!b?.is_default };
}

export function registerFlow(app: FastifyInstance, db: pg.Pool) {
  const party = async (c: string, id: string) => { const l = (await db.query('select id, name from ledger where id::text = $1 and company_id = $2', [id, c])).rows[0]; if (!l) throw new Bad('No such party', 404); return l; };
  const tx = async <T>(fn: (cl: pg.PoolClient) => Promise<T>) => { const cl = await db.connect(); try { await cl.query('begin'); const r = await fn(cl); await cl.query('commit'); return r; } catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); } };
  const stateOk = async (code: string) => { if (!(await db.query('select 1 from state where code = $1', [code])).rowCount) throw new Bad('Choose the state of the address'); };

  app.get('/api/ledgers/:id/addresses', h(async (req) => {
    const c = companyOf(req); await party(c, req.params.id);
    return (await db.query(`select ${COLS} from party_address a join state s on s.code = a.state_code where a.ledger_id = $1 and a.company_id = $2 and a.active order by a.is_default desc, a.label`, [req.params.id, c])).rows;
  }));

  app.post('/api/ledgers/:id/addresses', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const l = await party(c, req.params.id); const a = clean(req.body); await stateOk(a.state_code);
    const row = await tx(async cl => {
      if (a.is_default) await cl.query('update party_address set is_default = false where ledger_id = $1', [l.id]);
      if ((await cl.query('select 1 from party_address where ledger_id = $1 and lower(label) = lower($2)', [l.id, a.label])).rowCount) throw new Bad(`${l.name} already has an address called ${a.label}`, 409);
      return (await cl.query(`insert into party_address (company_id, ledger_id, label, name, gstin, line1, line2, city, pin, state_code, phone, is_default) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
        [c, l.id, a.label, a.name, a.gstin, a.line1, a.line2, a.city, a.pin, a.state_code, a.phone, a.is_default])).rows[0];
    });
    await audit(db, req, 'party_address', row.id, 'insert', null, { party: l.name, ...a });
    return { id: row.id };
  }));

  app.put('/api/party-addresses/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const old = (await db.query('select * from party_address where id::text = $1 and company_id = $2 and active', [req.params.id, c])).rows[0]; if (!old) throw new Bad('No such address', 404);
    const a = clean(req.body); await stateOk(a.state_code);
    await tx(async cl => {
      if (a.is_default) await cl.query('update party_address set is_default = false where ledger_id = $1 and id <> $2', [old.ledger_id, old.id]);
      if ((await cl.query('select 1 from party_address where ledger_id = $1 and lower(label) = lower($2) and id <> $3', [old.ledger_id, a.label, old.id])).rowCount) throw new Bad(`There is already an address called ${a.label}`, 409);
      await cl.query(`update party_address set label=$2, name=$3, gstin=$4, line1=$5, line2=$6, city=$7, pin=$8, state_code=$9, phone=$10, is_default=$11 where id = $1`,
        [old.id, a.label, a.name, a.gstin, a.line1, a.line2, a.city, a.pin, a.state_code, a.phone, a.is_default]);
    });
    await audit(db, req, 'party_address', old.id, 'update', old, a);
    return { ok: true };
  }));

  // Documents keep their own copy, so an address is only put away, never deleted.
  app.delete('/api/party-addresses/:id', h(async (req) => {
    mustEdit(req); const c = companyOf(req);
    const r = await db.query('update party_address set active = false, is_default = false where id::text = $1 and company_id = $2 and active returning id, label', [req.params.id, c]);
    if (!r.rowCount) throw new Bad('No such address', 404);
    await audit(db, req, 'party_address', r.rows[0].id, 'delete', r.rows[0], null);
    return { ok: true };
  }));

  /** FLW-03 What a receipt, payment, journal or contra voucher prints: company, party, amounts, bills settled, bank instrument, words. */
  app.get('/api/vouchers/:id/print', h(async (req) => {
    const c = companyOf(req);
    const v = (await db.query(`select v.id, v.number, to_char(v.date,'YYYY-MM-DD') date, v.status, v.ref_no, v.narration, v.is_optional, vt.base_type, vt.name type_name
      from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.id::text = $1 and v.company_id = $2`, [req.params.id, c])).rows[0];
    if (!v) throw new Bad('No such voucher', 404);
    const co = (await db.query(`select c.name, c.legal_name, c.address, c.phone, c.email, c.pan, c.state_code, s.name state_name,
        (select g.gstin from gst_registration g where g.company_id = c.id and g.valid_from <= $2 and (g.valid_to is null or g.valid_to >= $2) order by g.valid_from limit 1) gstin
      from company c left join state s on s.code = c.state_code where c.id = $1`, [c, v.date])).rows[0];
    const lines = (await db.query(`select vl.line_no, l.id ledger_id, l.name ledger, l.gstin, l.contact, vl.dr::float dr, vl.cr::float cr, vl.narration,
        coalesce((select array_agg(gc.code) from account_group gc where gc.id in (with recursive ch(id, parent_id) as (select g.id, g.parent_id from account_group g where g.id = l.group_id
          union all select p.id, p.parent_id from ch join account_group p on p.id = ch.parent_id) select id from ch) and gc.code is not null), '{}') codes,
        coalesce((select json_agg(json_build_object('ref_type', b.ref_type, 'bill_name', b.bill_name, 'amount', b.amount::float,
          'bill_date', (select to_char(min(v2.date),'YYYY-MM-DD') from bill_ref b2 join voucher_line l2 on l2.id = b2.voucher_line_id join voucher v2 on v2.id = l2.voucher_id
            where l2.ledger_id = vl.ledger_id and v2.company_id = v.company_id and b2.bill_name = b.bill_name and b2.ref_type = 'new' and v2.status <> 'cancelled')) order by b.bill_name) from bill_ref b where b.voucher_line_id = vl.id), '[]') bills,
        (select json_build_object('mode', bi.mode, 'instrument_no', bi.instrument_no, 'instrument_date', to_char(bi.instrument_date,'YYYY-MM-DD'), 'favouring', bi.favouring) from bank_instrument bi where bi.voucher_line_id = vl.id) bank
      from voucher_line vl join voucher v on v.id = vl.voucher_id join ledger l on l.id = vl.ledger_id where vl.voucher_id = $1 order by vl.line_no`, [v.id])).rows;
    const isMoney = (l: any) => l.codes.includes('bank') || l.codes.includes('cash') || l.codes.includes('bod');
    const dr = Math.round(lines.reduce((s: number, l: any) => s + (l.dr || 0), 0) * 100) / 100;
    // The amount on the slip: money in (receipt) or out (payment); for journals and contras, the total of one side.
    const money = lines.filter(isMoney);
    const amount = v.base_type === 'receipt' ? money.reduce((s: number, l: any) => s + (l.dr || 0) - (l.cr || 0), 0) : v.base_type === 'payment' ? money.reduce((s: number, l: any) => s + (l.cr || 0) - (l.dr || 0), 0) : dr;
    const a = Math.round(Math.abs(amount || dr) * 100) / 100;
    const others = lines.filter((l: any) => !isMoney(l));
    const partyLine = others.find((l: any) => l.codes.includes('sd') || l.codes.includes('sc')) || (['receipt', 'payment'].includes(v.base_type) ? others[0] : null);
    const contact = partyLine?.contact || {};
    const title = ({ receipt: 'Receipt', payment: 'Payment Voucher', journal: 'Journal Voucher', contra: 'Contra Voucher', revjournal: 'Reversing Journal' } as Record<string, string>)[v.base_type] || v.type_name;
    const pick = (x: any) => ({ line_no: x.line_no, ledger: x.ledger, dr: x.dr, cr: x.cr, narration: x.narration, bills: x.bills, bank: x.bank, money: isMoney(x) });
    return {
      id: v.id, number: v.number, date: v.date, status: v.status, optional: v.is_optional, ref_no: v.ref_no, narration: v.narration, base: v.base_type, title,
      company: { name: co.name, legal_name: co.legal_name, address: co.address || {}, phone: co.phone, email: co.email, pan: co.pan, gstin: co.gstin, state: co.state_code, state_name: co.state_name },
      party: partyLine ? { name: partyLine.ledger, gstin: partyLine.gstin, address: contact.address || null, city: contact.city || null, pin: contact.pin || null, email: contact.email || null, phone: contact.phone || null } : null,
      amount: a, words: inWords(a), lines: lines.map(pick),
      instrument: money.map((l: any) => l.bank && { ...l.bank, bank: l.ledger }).find(Boolean) || null,
      through: money.map((l: any) => l.ledger),
    };
  }));
}
