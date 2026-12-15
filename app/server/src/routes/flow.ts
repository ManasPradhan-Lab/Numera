// FLW-01..05 Day-to-day flow (research against Tally, Zoho, Busy, Odoo, Dec 2026).
// FLW-04 Bill to / Ship to: delivery addresses on a customer or supplier, picked on quotations, orders, challans and invoices.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { gstinProblem } from '../../../shared/gstin.ts';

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
}
