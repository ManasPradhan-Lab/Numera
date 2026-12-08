// FLT-03 renewals and compliance: vehicle and driver documents (RC, insurance, PUC, fitness, permits, road tax, FASTag, licence, medical)
// with validity, file and cost; renewal keeps the history; due list with 30/15/7-day steps; traffic challans with recovery from the driver;
// accidents, theft and damage with the insurance claim from intimation to settlement.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { fleetDb, upload } from './common.ts';
import { DOC_KINDS, docStatus, isDate, r2, remindStep, showReg } from './core.ts';

const VEHICLE_DOCS = ['rc', 'insurance', 'puc', 'fitness', 'permit', 'national_permit', 'road_tax', 'fastag', 'goods_permit', 'other'], DRIVER_DOCS = ['licence', 'medical', 'other'];
const money = (v: any) => { const x = v === '' || v == null ? 0 : Number(v); if (!(x >= 0) || !Number.isFinite(x)) throw new Bad('Amount must be 0 or more'); return r2(x); };

export function registerFleetRenewals(app: FastifyInstance, db: pg.Pool) {
  const F = fleetDb(db);
  const docs = async (c: string, f: { vehicle?: string; driver?: string; all?: boolean } = {}) => {
    const on = todayIst(); const args: any[] = [c]; let w = '';
    if (f.vehicle) { args.push(f.vehicle); w += ` and x.vehicle_id = $${args.length}`; } if (f.driver) { args.push(f.driver); w += ` and x.driver_id = $${args.length}`; } if (!f.all) w += ' and x.renewed_by is null';
    const rows = (await db.query(`select x.id, x.vehicle_id, v.reg_no, x.driver_id, d.name driver, x.kind, x.number, x.issuer, to_char(x.valid_from,'YYYY-MM-DD') valid_from, to_char(x.valid_to,'YYYY-MM-DD') valid_to,
        x.cost::float cost, x.paid_by_ledger_id, x.renewed_by, x.file is not null has_file, x.file_name, x.note, x.voucher_id, vo.number voucher
      from fleet_document x left join fleet_vehicle v on v.id = x.vehicle_id left join fleet_driver d on d.id = x.driver_id left join voucher vo on vo.id = x.voucher_id
      where x.company_id = $1 ${w} order by x.valid_to nulls last, x.kind`, args)).rows;
    return rows.map((x: any) => { const s = docStatus(x.valid_to, on, !!x.renewed_by); return { ...x, reg: x.reg_no ? showReg(x.reg_no) : null, kind_name: DOC_KINDS[x.kind], ...s, step: remindStep(s.days) }; });
  };
  /** Everything to renew within `days` (default 30) or already expired: documents, and driver licence / medical dates kept on the driver. */
  const due = async (c: string, days = 30) => {
    const on = todayIst(); const list = (await docs(c)).filter(x => x.days != null && x.days <= days);
    const drv = (await db.query(`select d.id, d.name, to_char(d.licence_expiry,'YYYY-MM-DD') l, to_char(d.medical_expiry,'YYYY-MM-DD') m,
        exists (select 1 from fleet_document x where x.driver_id = d.id and x.kind = 'licence' and x.renewed_by is null) has_l, exists (select 1 from fleet_document x where x.driver_id = d.id and x.kind = 'medical' and x.renewed_by is null) has_m
      from fleet_driver d where d.company_id = $1 and d.active`, [c])).rows;
    for (const d of drv) for (const [k, date, has] of [['licence', d.l, d.has_l], ['medical', d.m, d.has_m]] as const) { if (!date || has) continue; const s = docStatus(date, on, false);
      if (s.days != null && s.days <= days) list.push({ id: null, vehicle_id: null, reg: null, driver_id: d.id, driver: d.name, kind: k, kind_name: DOC_KINDS[k], valid_to: date, ...s, step: remindStep(s.days) } as any); }
    return list.sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  };
  app.get('/api/fleet/renewals', h(async (req) => { const c = companyOf(req); const d = Math.min(365, Math.max(0, +((req.query as any)?.days ?? 30) || 30)); return due(c, d); }));
  app.get('/api/fleet/documents', h(async (req) => { const q: any = req.query || {}; return docs(companyOf(req), { vehicle: q.vehicle_id, driver: q.driver_id, all: q.all === '1' }); }));
  app.post('/api/fleet/documents', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {};
    const v = b.vehicle_id ? await F.vehicle(c, b.vehicle_id) : null, d = !v ? await F.driver(c, b.driver_id) : null; if (!v && !d) throw new Bad('Choose the vehicle or the driver');
    if (!(v ? VEHICLE_DOCS : DRIVER_DOCS).includes(b.kind)) throw new Bad(v ? 'Choose the kind of vehicle document' : 'A driver document is a licence, medical certificate or other');
    if (b.valid_from && !isDate(b.valid_from)) throw new Bad('Valid-from date is not right'); if (b.valid_to && !isDate(b.valid_to)) throw new Bad('Valid-to date is not right');
    if (!b.valid_to && !['rc', 'other', 'fastag'].includes(b.kind)) throw new Bad(`Give the date the ${DOC_KINDS[b.kind]} is valid to`);
    if (b.valid_from && b.valid_to && b.valid_to < b.valid_from) throw new Bad('Valid-to is before valid-from');
    const cost = money(b.cost); const payer = await F.ledger(c, b.paid_by_ledger_id, 'paid-from account'); const file = upload(b.file, true);
    const old = b.renews_id ? (await db.query(`select id, kind, vehicle_id, driver_id, renewed_by from fleet_document where id = $1 and company_id = $2`, [b.renews_id, c]).catch(() => ({ rows: [] }))).rows[0] : null;
    if (b.renews_id && (!old || old.kind !== b.kind || (old.vehicle_id ?? null) !== (v?.id ?? null) || (old.driver_id ?? null) !== (d?.id ?? null))) throw new Bad('The document being renewed is not the same kind for the same vehicle or driver');
    if (old?.renewed_by) throw new Bad('That document is already renewed');
    const id = (await db.query(`insert into fleet_document (company_id, vehicle_id, driver_id, kind, number, issuer, valid_from, valid_to, cost, paid_by_ledger_id, file, file_mime, file_name, note, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`, [c, v?.id ?? null, d?.id ?? null, b.kind, str(b.number) || null, str(b.issuer) || null, b.valid_from || null, b.valid_to || null, cost, payer?.id ?? null,
      file?.data ?? null, file?.mime ?? null, file ? str(b.file_name) || 'document' : null, str(b.note, 1000) || null, (req as any).user?.id ?? null])).rows[0].id;
    // A new document of the same kind replaces the one in force (the latest one before it), so the due list shows only what is current.
    await db.query(`update fleet_document set renewed_by = $2 where company_id = $1 and id <> $2 and renewed_by is null and kind = $3 and kind <> 'other' and vehicle_id is not distinct from $4 and driver_id is not distinct from $5
      and (id = $6 or $6::uuid is null) and coalesce(valid_to, '1900-01-01') <= coalesce($7::date, '2999-12-31')`, [c, id, b.kind, v?.id ?? null, d?.id ?? null, old?.id ?? null, b.valid_to || null]);
    if (d && ['licence', 'medical'].includes(b.kind) && b.valid_to) await db.query(`update fleet_driver set ${b.kind === 'licence' ? 'licence_expiry' : 'medical_expiry'} = $2 ${b.kind === 'licence' && b.number ? ', licence_no = coalesce(licence_no, $3)' : ''} where id = $1`,
      b.kind === 'licence' && b.number ? [d.id, b.valid_to, str(b.number).toUpperCase()] : [d.id, b.valid_to]);
    await audit(db, req, 'fleet_document', id, 'insert', null, { kind: b.kind, vehicle: v?.reg_no, driver: d?.name, valid_to: b.valid_to, cost }); return { id }; }));
  app.get('/api/fleet/documents/:id/file', async (req: any, reply) => { let c: string; try { c = companyOf(req); } catch { return reply.code(403).send({ error: 'Sign in' }); }
    const r = (await db.query(`select file, file_mime, file_name from fleet_document where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!r?.file) return reply.code(404).send({ error: 'No file' });
    return reply.header('content-type', r.file_mime).header('x-content-type-options', 'nosniff').header('content-disposition', `inline; filename="${String(r.file_name).replace(/[^\w.\- ]/g, '')}"`).send(r.file); });
  app.delete('/api/fleet/documents/:id', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req);
    const x = (await db.query(`select id, voucher_id from fleet_document where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!x) throw new Bad('No document like that', 404);
    if (x.voucher_id) throw new Bad('Its cost is in the books: cancel that voucher first');
    await db.query(`update fleet_document set renewed_by = null where renewed_by = $1`, [x.id]); await db.query(`delete from fleet_document where id = $1`, [x.id]);
    await audit(db, req, 'fleet_document', x.id, 'delete', null, null); return { ok: true }; }));

  // ---------- traffic challans ----------
  const challans = async (c: string) => (await db.query(`select x.id, x.vehicle_id, v.reg_no, x.driver_id, d.name driver, x.challan_no, to_char(x.date,'YYYY-MM-DD') date, x.place, x.offence, x.amount::float amount, x.status,
      to_char(x.paid_on,'YYYY-MM-DD') paid_on, x.paid_by_ledger_id, x.recover, x.recovered::float recovered, x.voucher_id, vo.number voucher
    from fleet_challan x join fleet_vehicle v on v.id = x.vehicle_id left join fleet_driver d on d.id = x.driver_id left join voucher vo on vo.id = x.voucher_id where x.company_id = $1 order by x.status = 'unpaid' desc, x.date desc limit 500`, [c])).rows
    .map((x: any) => ({ ...x, reg: showReg(x.reg_no) }));
  app.get('/api/fleet/challans', h(async (req) => challans(companyOf(req))));
  app.post('/api/fleet/challans', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const v = await F.vehicle(c, b.vehicle_id);
    const no = str(b.challan_no); if (!no) throw new Bad('Give the challan number'); if (!isDate(b.date) || b.date > todayIst()) throw new Bad('Give the challan date (not in the future)');
    const off = str(b.offence); if (!off) throw new Bad('Say what the offence was'); const amt = money(b.amount); if (!(amt > 0)) throw new Bad('Give the fine amount');
    // The driver who had the vehicle that day, unless given.
    const drv = b.driver_id ? (await F.driver(c, b.driver_id))!.id : (await db.query(`select driver_id from fleet_assignment where vehicle_id = $1 and from_date <= $2 and (to_date is null or to_date >= $2) order by from_date desc limit 1`, [v.id, b.date])).rows[0]?.driver_id ?? null;
    const id = (await db.query(`insert into fleet_challan (company_id, vehicle_id, driver_id, challan_no, date, place, offence, amount, recover) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
      [c, v.id, drv, no, b.date, str(b.place) || null, off, amt, !!b.recover]).catch(e => { if (e.code === '23505') throw new Bad(`Challan ${no} is already entered`, 409); throw e; })).rows[0].id;
    await audit(db, req, 'fleet_challan', id, 'insert', null, { challan_no: no, amount: amt }); return { id, driver_id: drv }; }));
  app.post('/api/fleet/challans/:id/status', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {};
    const x = (await db.query(`select * from fleet_challan where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!x) throw new Bad('No challan like that', 404);
    if (x.voucher_id) throw new Bad('This fine is already in the books');
    const st = b.status; if (!['unpaid', 'paid', 'contested', 'waived'].includes(st)) throw new Bad('Choose the status');
    const paidOn = st === 'paid' ? (isDate(b.paid_on) ? b.paid_on : todayIst()) : null; const payer = st === 'paid' ? await F.ledger(c, b.paid_by_ledger_id, 'paid-from account') : null;
    await db.query(`update fleet_challan set status = $2, paid_on = $3, paid_by_ledger_id = $4, recover = coalesce($5, recover) where id = $1`, [x.id, st, paidOn, payer?.id ?? null, typeof b.recover === 'boolean' ? b.recover : null]);
    // Paid and to be recovered from the driver: the fine goes on the driver's running account once.
    const rec = typeof b.recover === 'boolean' ? b.recover : x.recover;
    if (st === 'paid' && rec && x.driver_id && !(await db.query(`select 1 from fleet_driver_txn where kind = 'recovery' and note = $1`, ['challan:' + x.id])).rowCount) {
      await db.query(`insert into fleet_driver_txn (company_id, driver_id, date, kind, amount, note) values ($1,$2,$3,'recovery',$4,$5)`, [c, x.driver_id, paidOn, x.amount, 'challan:' + x.id]);
      await db.query(`update fleet_challan set recovered = amount where id = $1`, [x.id]); }
    await audit(db, req, 'fleet_challan', x.id, 'update', { status: x.status }, { status: st }); return { ok: true }; }));

  // ---------- accidents and insurance claims ----------
  const incidents = async (c: string) => (await db.query(`select x.id, x.number, x.vehicle_id, v.reg_no, x.driver_id, d.name driver, to_char(x.date,'YYYY-MM-DD') date, x.kind, x.place, x.description, x.third_party, x.fir_no, x.insurer,
      x.claim_no, x.surveyor, x.estimate::float estimate, x.claimed::float claimed, x.approved::float approved, x.received::float received, to_char(x.received_on,'YYYY-MM-DD') received_on, x.status, x.job_id, j.number job,
      coalesce(j.parts_cost + j.labour_cost + j.outside_cost, 0)::float repair_cost
    from fleet_incident x join fleet_vehicle v on v.id = x.vehicle_id left join fleet_driver d on d.id = x.driver_id left join fleet_job j on j.id = x.job_id where x.company_id = $1 order by x.date desc limit 300`, [c])).rows
    .map((x: any) => ({ ...x, reg: showReg(x.reg_no), gap: r2(Math.max(0, (x.repair_cost || x.estimate) - x.received)) }));
  app.get('/api/fleet/incidents', h(async (req) => incidents(companyOf(req))));
  const cleanI = async (c: string, b: any) => { const v = await F.vehicle(c, b.vehicle_id); const d = await F.driver(c, b.driver_id);
    if (!isDate(b.date) || b.date > todayIst()) throw new Bad('Give the date (not in the future)'); const desc = str(b.description, 2000); if (!desc) throw new Bad('Say what happened');
    const kind = ['accident', 'theft', 'damage', 'fire', 'other'].includes(b.kind) ? b.kind : 'accident';
    const st = ['open', 'claimed', 'approved', 'settled', 'rejected', 'closed'].includes(b.status) ? b.status : 'open';
    const [est, cl, ap, rc] = [money(b.estimate), money(b.claimed), money(b.approved), money(b.received)];
    if (ap > cl && cl > 0) throw new Bad('Approved is more than claimed'); if (rc > 0 && !isDate(b.received_on)) throw new Bad('Give the date the claim money came');
    if (st === 'claimed' && !str(b.claim_no)) throw new Bad('Give the claim number from the insurer');
    const job = b.job_id ? (await db.query(`select id from fleet_job where id = $1 and company_id = $2 and vehicle_id = $3`, [b.job_id, c, v.id]).catch(() => ({ rows: [] }))).rows[0]?.id : null; if (b.job_id && !job) throw new Bad('That job card is not for this vehicle');
    return [v.id, d?.id ?? null, b.date, kind, str(b.place) || null, desc, !!b.third_party, str(b.fir_no) || null, str(b.insurer) || null, str(b.claim_no) || null, str(b.surveyor) || null, est, cl, ap, rc, rc > 0 ? b.received_on : null, st, job]; };
  app.post('/api/fleet/incidents', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const v = await cleanI(c, req.body || {});
    const r = await F.numbered(c, 'fleet_incident', 'FA', async n => (await db.query(`insert into fleet_incident (company_id, number, vehicle_id, driver_id, date, kind, place, description, third_party, fir_no, insurer, claim_no, surveyor, estimate, claimed, approved, received, received_on, status, job_id)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) returning id, number`, [c, n, ...v])).rows[0]);
    await audit(db, req, 'fleet_incident', r.id, 'insert', null, { number: r.number }); return r; }));
  app.put('/api/fleet/incidents/:id', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req);
    const x = (await db.query(`select id, status from fleet_incident where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!x) throw new Bad('No incident like that', 404);
    const v = await cleanI(c, req.body || {});
    await db.query(`update fleet_incident set vehicle_id=$2, driver_id=$3, date=$4, kind=$5, place=$6, description=$7, third_party=$8, fir_no=$9, insurer=$10, claim_no=$11, surveyor=$12, estimate=$13, claimed=$14, approved=$15, received=$16, received_on=$17, status=$18, job_id=$19 where id = $1`, [x.id, ...v]);
    await audit(db, req, 'fleet_incident', x.id, 'update', { status: x.status }, { status: v[16] }); return { ok: true }; }));
}
