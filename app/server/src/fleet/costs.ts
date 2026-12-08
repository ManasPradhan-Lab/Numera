// FLT-08 fleet costs: cost per km by vehicle and head (fuel, service, tyres, insurance/tax/permits spread over their validity, fines,
// trip expenses, depreciation), utilisation and idle vehicles; fleet costs posted to the books in one voucher per paying account with
// a cost centre per vehicle; GST on passenger-vehicle repairs kept in the cost (CGST s.17(5)). FLT-10 fleet dashboard and alerts.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, todayIst } from '../routes/common.ts';
import type { Books } from './books.ts';
import { DOC_KINDS, HEADS, costPerKm, daysBetween, isDate, itcBlocked, r1, r2, serviceDue, showReg, spread } from './core.ts';
import { TRIP_HEADS } from './trips.ts';

type Item = { kind: string; id: string; date: string; vehicle_id: string | null; reg: string | null; head: string; what: string; amount: number; ledger_id: string | null; ledger: string | null; note?: string; receipt?: boolean; lines?: { head: string; amount: number }[]; driver_id?: string };

export function registerFleetCosts(app: FastifyInstance, db: pg.Pool, B: Books) {
  const range = (q: any) => { const to = isDate(q?.to) ? q.to : todayIst(); const from = isDate(q?.from) ? q.from : to.slice(0, 8) + '01'; if (from > to) throw new Bad('From is after to'); return { from, to }; };
  /** Costs, km and days used of each vehicle between two dates. */
  const costs = async (c: string, from: string, to: string) => {
    const vs = (await db.query(`select id, reg_no, kind, seats, asset_id, cost_centre_id, status from fleet_vehicle where company_id = $1 and (status <> 'sold' or sold_on >= $2) order by reg_no`, [c, from])).rows;
    const q = async (sql: string) => new Map((await db.query(sql, [c, from, to])).rows.map((r: any) => [r.vehicle_id, Number(r.amount) || 0]));
    const [fuel, svc, tyres, fines, trip, km, used] = await Promise.all([
      q(`select vehicle_id, sum(amount) amount from fleet_fuel where company_id = $1 and date between $2 and $3 group by 1`),
      (async () => { const rows = (await db.query(`select j.vehicle_id, v.kind, v.seats, j.parts_cost + j.labour_cost + j.outside_cost amount, j.gst from fleet_job j join fleet_vehicle v on v.id = j.vehicle_id where j.company_id = $1 and j.status = 'closed' and j.closed_on between $2 and $3`, [c, from, to])).rows;
        const m = new Map<string, number>(); for (const r of rows) m.set(r.vehicle_id, (m.get(r.vehicle_id) ?? 0) + Number(r.amount) + (itcBlocked(r.kind, r.seats) ? Number(r.gst) : 0)); return m; })(),
      q(`select vehicle_id, sum(cost) amount from fleet_tyre_move where company_id = $1 and action = 'fit' and date between $2 and $3 group by 1`),
      q(`select vehicle_id, sum(amount - recovered) amount from fleet_challan where company_id = $1 and status = 'paid' and date between $2 and $3 group by 1`),
      q(`select t.vehicle_id, sum(e.amount) amount from fleet_trip_expense e join fleet_trip t on t.id = e.trip_id where t.company_id = $1 and t.status <> 'cancelled' and t.start_on between $2 and $3 group by 1`),
      q(`select v.id vehicle_id, greatest(0, coalesce((select max(reading) from fleet_odometer o where o.vehicle_id = v.id and o.on_date <= $3),0)
          - coalesce((select max(reading) from fleet_odometer o where o.vehicle_id = v.id and o.on_date < $2), (select min(reading) from fleet_odometer o where o.vehicle_id = v.id and o.on_date between $2 and $3), 0)) amount from fleet_vehicle v where v.company_id = $1`),
      q(`select vehicle_id, count(distinct d) amount from (select vehicle_id, date d from fleet_fuel where company_id = $1 and date between $2 and $3
          union select t.vehicle_id, g::date from fleet_trip t, generate_series(t.start_on, least(coalesce(t.end_on, $3::date), $3::date), interval '1 day') g where t.company_id = $1 and t.status <> 'cancelled' and t.start_on <= $3 and coalesce(t.end_on, $3::date) >= $2 and g::date >= $2) x group by 1`)]);
    const docs = (await db.query(`select vehicle_id, cost::float cost, to_char(valid_from,'YYYY-MM-DD') f, to_char(valid_to,'YYYY-MM-DD') t from fleet_document where company_id = $1 and vehicle_id is not null and cost > 0`, [c])).rows;
    const dep = await B.depreciation(c, from, to); const days = daysBetween(from, to) + 1;
    return vs.map((v: any) => { const heads: Record<string, number> = { fuel: r2(fuel.get(v.id) ?? 0), service: r2(svc.get(v.id) ?? 0), tyres: r2(tyres.get(v.id) ?? 0),
        renewals: r2(docs.filter((d: any) => d.vehicle_id === v.id).reduce((s: number, d: any) => s + spread(d.cost, d.f, d.t, from, to), 0)), fines: r2(fines.get(v.id) ?? 0), trip: r2(trip.get(v.id) ?? 0),
        depreciation: r2(v.asset_id ? dep.get(v.asset_id) ?? 0 : 0) };
      const k = r1(km.get(v.id) ?? 0), cpk = costPerKm(heads, k), u = used.get(v.id) ?? 0;
      return { vehicle_id: v.id, reg: showReg(v.reg_no), kind: v.kind, status: v.status, heads, km: k, ...cpk, days_used: u, utilisation: Math.round(u / days * 100) }; });
  };
  app.get('/api/fleet/costs', h(async (req) => { const c = companyOf(req); const { from, to } = range(req.query); const rows = await costs(c, from, to);
    const tot: Record<string, number> = Object.fromEntries(Object.keys(HEADS).map(k => [k, r2(rows.reduce((s, r) => s + r.heads[k], 0))]));
    const km = r1(rows.reduce((s, r) => s + r.km, 0)); return { from, to, heads: HEADS, rows, totals: { heads: tot, ...costPerKm(tot, km), km } }; }));
  /** Month by month, for the trend (last 6 months). */
  app.get('/api/fleet/costs/trend', h(async (req) => { const c = companyOf(req); const on = todayIst(); const out = [];
    for (let i = 5; i >= 0; i--) { const d = new Date(Date.UTC(+on.slice(0, 4), +on.slice(5, 7) - 1 - i, 1)); const from = d.toISOString().slice(0, 10); const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
      const rows = await costs(c, from, end < on ? end : on); const total = r2(rows.reduce((s, r) => s + r.total, 0)), km = r1(rows.reduce((s, r) => s + r.km, 0));
      out.push({ month: from.slice(0, 7), total, km, per_km: km > 0 ? r2(total / km) : null }); }
    return out; }));

  // ---------- posting to the books ----------
  const unposted = async (c: string): Promise<Item[]> => {
    const out: Item[] = []; const q = async (sql: string) => (await db.query(sql, [c])).rows;
    for (const f of await q(`select f.id, to_char(f.date,'YYYY-MM-DD') date, f.vehicle_id, v.reg_no, f.amount::float amount, f.pay_mode, f.driver_id, d.advance_ledger_id, f.station, f.litres::float litres from fleet_fuel f join fleet_vehicle v on v.id = f.vehicle_id left join fleet_driver d on d.id = f.driver_id
        where f.company_id = $1 and f.voucher_id is null and f.amount > 0 and f.pay_mode <> 'company_pump' order by f.date`))
      out.push({ kind: 'fuel', id: f.id, date: f.date, vehicle_id: f.vehicle_id, reg: showReg(f.reg_no), head: 'fuel', what: `Fuel ${f.litres} L${f.station ? ' at ' + f.station : ''}`, amount: f.amount, ledger_id: f.pay_mode === 'driver' ? 'driver:' + f.driver_id : null, ledger: f.pay_mode === 'driver' ? 'Driver advance' : null, note: f.pay_mode, driver_id: f.driver_id });
    for (const x of await q(`select x.id, to_char(coalesce(x.valid_from, x.created_at::date),'YYYY-MM-DD') date, x.vehicle_id, v.reg_no, x.kind, x.number, x.cost::float amount, x.paid_by_ledger_id, l.name ledger from fleet_document x join fleet_vehicle v on v.id = x.vehicle_id left join ledger l on l.id = x.paid_by_ledger_id
        where x.company_id = $1 and x.voucher_id is null and x.cost > 0 order by 2`))
      out.push({ kind: 'document', id: x.id, date: x.date, vehicle_id: x.vehicle_id, reg: showReg(x.reg_no), head: 'renewals', what: `${DOC_KINDS[x.kind]}${x.number ? ' ' + x.number : ''}`, amount: x.amount, ledger_id: x.paid_by_ledger_id, ledger: x.ledger });
    for (const x of await q(`select x.id, to_char(x.paid_on,'YYYY-MM-DD') date, x.vehicle_id, v.reg_no, x.challan_no, x.amount::float amount, x.paid_by_ledger_id, l.name ledger from fleet_challan x join fleet_vehicle v on v.id = x.vehicle_id left join ledger l on l.id = x.paid_by_ledger_id
        where x.company_id = $1 and x.voucher_id is null and x.status = 'paid' order by 2`))
      out.push({ kind: 'challan', id: x.id, date: x.date, vehicle_id: x.vehicle_id, reg: showReg(x.reg_no), head: 'fines', what: `Challan ${x.challan_no}`, amount: x.amount, ledger_id: x.paid_by_ledger_id, ledger: x.ledger });
    for (const x of await q(`select e.id, to_char(t.start_on,'YYYY-MM-DD') date, t.vehicle_id, v.reg_no, t.number, e.head, e.amount::float amount, e.paid_by from fleet_trip_expense e join fleet_trip t on t.id = e.trip_id join fleet_vehicle v on v.id = t.vehicle_id
        where e.company_id = $1 and e.voucher_id is null and e.paid_by <> 'driver' and t.status <> 'cancelled' order by 2`))
      out.push({ kind: 'trip_expense', id: x.id, date: x.date, vehicle_id: x.vehicle_id, reg: showReg(x.reg_no), head: 'trip', what: `${TRIP_HEADS[x.head]} on ${x.number}${x.paid_by === 'fastag' ? ' (FASTag)' : ''}`, amount: x.amount, ledger_id: null, ledger: null, note: x.paid_by });
    for (const x of await q(`select j.id, to_char(j.closed_on,'YYYY-MM-DD') date, j.vehicle_id, v.reg_no, v.kind, v.seats, j.number, (j.labour_cost + j.outside_cost)::float amount, j.gst::float gst, j.supplier_ledger_id, l.name ledger from fleet_job j join fleet_vehicle v on v.id = j.vehicle_id left join ledger l on l.id = j.supplier_ledger_id
        where j.company_id = $1 and j.voucher_id is null and j.status = 'closed' and j.labour_cost + j.outside_cost > 0 order by 2`)) {
      const blocked = itcBlocked(x.kind, x.seats);
      out.push({ kind: 'job', id: x.id, date: x.date, vehicle_id: x.vehicle_id, reg: showReg(x.reg_no), head: 'service', what: `Job card ${x.number}${blocked && x.gst > 0 ? ' with GST (no credit, s.17(5))' : ''}`, amount: r2(x.amount + (blocked ? x.gst : 0)), ledger_id: x.supplier_ledger_id, ledger: x.ledger,
        note: !blocked && x.gst > 0 ? 'gst_credit' : undefined }); }
    // Driver's expenses on closed trips: debit the heads, credit the driver's advance account.
    for (const x of await q(`select t.id, to_char(t.end_on,'YYYY-MM-DD') date, t.vehicle_id, v.reg_no, t.number, t.driver_id, d.name driver, json_agg(json_build_object('head', e.head, 'amount', e.amount)) lines, sum(e.amount)::float amount
        from fleet_trip t join fleet_vehicle v on v.id = t.vehicle_id join fleet_driver d on d.id = t.driver_id join fleet_trip_expense e on e.trip_id = t.id and e.paid_by = 'driver' and e.voucher_id is null
        where t.company_id = $1 and t.status = 'closed' group by t.id, v.reg_no, d.name order by 2`))
      out.push({ kind: 'driver_trip', id: x.id, date: x.date, vehicle_id: x.vehicle_id, reg: showReg(x.reg_no), head: 'trip', what: `${x.driver}'s expenses on ${x.number}`, amount: x.amount, ledger_id: 'driver:' + x.driver_id, ledger: `Driver Advance - ${x.driver}`, lines: x.lines.map((l: any) => ({ head: l.head, amount: Number(l.amount) })), driver_id: x.driver_id });
    for (const x of await q(`select x.id, to_char(x.date,'YYYY-MM-DD') date, x.kind, x.amount::float amount, x.ledger_id, l.name ledger, x.driver_id, d.name driver from fleet_driver_txn x join fleet_driver d on d.id = x.driver_id left join ledger l on l.id = x.ledger_id
        where x.company_id = $1 and x.voucher_id is null and x.kind in ('advance','returned','paid_out') order by 2`))
      out.push({ kind: 'driver_txn', id: x.id, date: x.date, vehicle_id: null, reg: null, head: 'driver', what: `${x.kind === 'advance' ? 'Advance to' : x.kind === 'returned' ? 'Cash returned by' : 'Paid to'} ${x.driver}`, amount: x.amount, ledger_id: x.ledger_id, ledger: x.ledger, receipt: x.kind === 'returned', driver_id: x.driver_id });
    return out;
  };
  app.get('/api/fleet/unposted', h(async (req) => unposted(companyOf(req))));
  app.post('/api/fleet/post', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req); const b: any = req.body || {};
    const date = isDate(b.date) ? b.date : todayIst(); const want = new Set<string>((Array.isArray(b.items) ? b.items : []).map((i: any) => `${i.kind}:${i.id}`)); if (!want.size) throw new Bad('Choose what to post');
    const all = (await unposted(c)).filter(i => want.has(`${i.kind}:${i.id}`)); if (all.length !== want.size) throw new Bad('Some of these are already posted or changed: refresh');
    const gst = all.find(i => i.note === 'gst_credit'); if (gst) throw new Bad(`${gst.what} has GST you can claim: book the workshop's bill in Purchase Bill (PI01) and link it to the job card, so the credit is taken`);
    const vehicles = new Map((await db.query(`select id, reg_no, cost_centre_id from fleet_vehicle where company_id = $1`, [c])).rows.map((v: any) => [v.id, v]));
    const drivers = new Map((await db.query(`select id, name from fleet_driver where company_id = $1`, [c])).rows.map((d: any) => [d.id, d]));
    // An entry keeps its own paying account (the document's agent, the job's workshop, the driver); the account chosen on the screen is for the rest.
    const credit = async (i: Item) => { const l = i.ledger_id || b.credit_ledger_id; if (!l) throw new Bad(`Choose the account that paid for ${i.what}${i.reg ? ' (' + i.reg + ')' : ''}`);
      if (String(l).startsWith('driver:')) { const d = drivers.get(String(l).slice(7)); if (!d) throw new Bad(`${i.what}: no driver to charge it to`); return B.driverLedger(c, d); }
      await B.ledgerKind(c, l); return String(l); };
    const groups = new Map<string, { credit: string; receipt: boolean; lines: { ledger_id: string; amount: number; cost_centre_id?: string | null; narration?: string }[]; items: Item[] }>();
    for (const i of all) {
      let cr: string, receipt = false; const lines: { ledger_id: string; amount: number; cost_centre_id?: string | null; narration?: string }[] = [];
      if (i.kind === 'driver_txn') { const dl = await B.driverLedger(c, drivers.get(i.driver_id!)!); cr = i.ledger_id!; receipt = !!i.receipt; lines.push({ ledger_id: dl, amount: i.amount, narration: i.what }); }
      else { cr = await credit(i); const cc = i.vehicle_id ? vehicles.get(i.vehicle_id)?.cost_centre_id ?? null : null;
        for (const l of i.lines ?? [{ head: i.head, amount: i.amount }]) lines.push({ ledger_id: await B.expenseLedger(c, i.kind === 'driver_trip' || i.kind === 'trip_expense' ? 'trip' : i.head), amount: l.amount, cost_centre_id: cc, narration: `${i.reg ?? ''} ${i.what}`.trim() }); }
      const k = `${cr}:${receipt}`; const g = groups.get(k) ?? { credit: cr, receipt, lines: [], items: [] }; g.lines.push(...lines); g.items.push(i); groups.set(k, g); }
    const done: { number: string; amount: number; approval?: string }[] = [];
    for (const g of groups.values()) {
      // Lines of the same ledger and cost centre are added together; the narration lists what went in.
      const merged = new Map<string, { ledger_id: string; amount: number; cost_centre_id?: string | null; narration?: string }>();
      for (const l of g.lines) { const k = `${l.ledger_id}:${l.cost_centre_id ?? ''}`; const m = merged.get(k); if (m) { m.amount = r2(m.amount + l.amount); m.narration = (m.narration + '; ' + l.narration).slice(0, 200); } else merged.set(k, { ...l }); }
      const v = await B.post(req, c, { date, credit_ledger_id: g.credit, receipt: g.receipt, narration: `Fleet costs posted ${date}: ${g.items.length} entr${g.items.length === 1 ? 'y' : 'ies'}`, lines: [...merged.values()] });
      for (const i of g.items) { const t = { fuel: 'fleet_fuel', document: 'fleet_document', challan: 'fleet_challan', trip_expense: 'fleet_trip_expense', job: 'fleet_job', driver_txn: 'fleet_driver_txn' }[i.kind];
        if (t) await db.query(`update ${t} set voucher_id = $2 where id = $1`, [i.id, v.id]); else if (i.kind === 'driver_trip') await db.query(`update fleet_trip_expense set voucher_id = $2 where trip_id = $1 and paid_by = 'driver' and voucher_id is null`, [i.id, v.id]); }
      const amount = r2(g.items.reduce((s, i) => s + i.amount, 0));
      await db.query(`insert into fleet_posting (company_id, date, voucher_id, amount, items, created_by) values ($1,$2,$3,$4,$5,$6)`, [c, date, v.id, amount, JSON.stringify(g.items.map(i => ({ kind: i.kind, id: i.id }))), (req as any).user?.id ?? null]);
      done.push({ number: v.number, amount, approval: v.approval }); }
    await audit(db, req, 'fleet_posting', c, 'post', null, { vouchers: done.map(d => d.number) }); return { vouchers: done }; }));
  /** Links a purchase bill booked for a job card's workshop bill (GST credit taken there), so the job is not posted again. */
  app.post('/api/fleet/jobs/:id/booked', h(async (req) => { mustEdit(req, 'acc'); const c = companyOf(req);
    const v = (await db.query(`select v.id, v.number from voucher v where v.company_id = $1 and (v.id::text = $2 or v.number = $2) and v.status = 'posted'`, [c, String(req.body?.voucher ?? '')])).rows[0]; if (!v) throw new Bad('No posted voucher with that number');
    const r = await db.query(`update fleet_job set voucher_id = $3 where id = $1 and company_id = $2 and status = 'closed' and voucher_id is null`, [req.params.id, c, v.id]).catch(() => ({ rowCount: 0 })); if (!r.rowCount) throw new Bad('Only a closed job card not yet in the books');
    await audit(db, req, 'fleet_job', req.params.id, 'update', null, { voucher: v.number }); return { ok: true }; }));
  app.get('/api/fleet/postings', h(async (req) => (await db.query(`select p.id, to_char(p.date,'YYYY-MM-DD') date, v.number voucher, v.status, p.amount::float amount, jsonb_array_length(p.items) items from fleet_posting p left join voucher v on v.id = p.voucher_id
    where p.company_id = $1 order by p.created_at desc limit 100`, [companyOf(req)])).rows));

  // ---------- FLT-10 dashboard and alerts ----------
  const summary = async (c: string) => { const on = todayIst(), m0 = on.slice(0, 8) + '01';
    const one = async (sql: string, args: any[] = [c]) => (await db.query(sql, args)).rows[0];
    const [veh, docs, drv, svc, jobs, defects, fuel, ch, claims, trips, idle] = await Promise.all([
      one(`select count(*) filter (where status <> 'sold')::int total, count(*) filter (where status = 'active')::int active, count(*) filter (where status = 'in_shop')::int in_shop, count(*) filter (where status = 'idle')::int idle from fleet_vehicle where company_id = $1`),
      one(`select count(*) filter (where valid_to < $2)::int expired, count(*) filter (where valid_to between $2 and $2::date + 30)::int due from fleet_document where company_id = $1 and renewed_by is null`, [c, on]),
      one(`select count(*) filter (where licence_expiry < $2 or medical_expiry < $2)::int expired, count(*) filter (where licence_expiry between $2 and $2::date + 30 or medical_expiry between $2 and $2::date + 30)::int due from fleet_driver where company_id = $1 and active`, [c, on]),
      (async () => { const rows = (await db.query(`select p.every_km::float every_km, p.every_days, p.last_km::float last_km, to_char(p.last_on,'YYYY-MM-DD') last_on, v.odometer::float odometer from fleet_service_plan p join fleet_vehicle v on v.id = p.vehicle_id where p.company_id = $1 and p.active and v.status <> 'sold'`, [c])).rows;
        const s = rows.map((p: any) => serviceDue(p, p.odometer, on).status); return { overdue: s.filter(x => x === 'overdue').length, due: s.filter(x => x === 'due').length }; })(),
      one(`select count(*)::int open from fleet_job where company_id = $1 and status = 'open'`),
      one(`select count(*)::int open, count(*) filter (where severity = 'unsafe')::int unsafe from fleet_defect where company_id = $1 and status = 'open'`),
      one(`select count(*) filter (where cardinality(flags) > 0)::int flagged, coalesce(sum(amount),0)::float spent, coalesce(sum(litres),0)::float litres from fleet_fuel where company_id = $1 and date >= $2::date - 30`, [c, on]),
      one(`select count(*)::int unpaid, coalesce(sum(amount),0)::float amount from fleet_challan where company_id = $1 and status = 'unpaid'`),
      one(`select count(*)::int open, coalesce(sum(greatest(estimate, claimed) - received),0)::float pending from fleet_incident where company_id = $1 and status in ('open','claimed','approved')`),
      one(`select count(*)::int open, count(*) filter (where start_on < $2::date - 3)::int long from fleet_trip where company_id = $1 and status = 'open'`, [c, on]),
      one(`select count(*)::int n from fleet_vehicle v where v.company_id = $1 and v.status = 'active' and coalesce((select max(on_date) from fleet_odometer o where o.vehicle_id = v.id), '1900-01-01') < $2::date - 7`, [c, on])]);
    const bal = (await db.query(`select coalesce(sum(case when kind in ('advance','recovery','paid_out') then amount else -amount end),0)::float b from fleet_driver_txn where company_id = $1`, [c])).rows[0].b;
    const unpostedN = (await unposted(c)).length;
    return { on, month_from: m0, vehicles: veh, renewals: { expired: docs.expired + drv.expired, due: docs.due + drv.due }, service: svc, jobs_open: jobs.open, defects, fuel, challans: ch, claims, trips, idle: idle.n, driver_balance: r2(bal), unposted: unpostedN };
  };
  app.get('/api/fleet/dashboard', h(async (req) => { const c = companyOf(req); const s = await summary(c); const rows = await costs(c, s.month_from, s.on);
    const tot: Record<string, number> = Object.fromEntries(Object.keys(HEADS).map(k => [k, r2(rows.reduce((a, r) => a + r.heads[k], 0))])); const km = r1(rows.reduce((a, r) => a + r.km, 0));
    return { ...s, month: { heads: tot, ...costPerKm(tot, km), km, utilisation: rows.length ? Math.round(rows.reduce((a, r) => a + r.utilisation, 0) / rows.length) : 0 },
      top: rows.filter(r => r.per_km != null).sort((a, b) => b.per_km! - a.per_km!).slice(0, 5), heads: HEADS }; }));
  /** For the Alerts list (PLT-17). */
  app.get('/api/fleet/alerts', h(async (req) => { const s = await summary(companyOf(req)); const out: { code: string; level: string; title: string; detail: string; count: number; go: string }[] = [];
    const add = (code: string, level: string, n: number, title: string, detail: string, go: string) => { if (n > 0) out.push({ code, level, title, detail, count: n, go }); };
    add('fleet_docs_expired', 'error', s.renewals.expired, `${s.renewals.expired} vehicle or driver document${s.renewals.expired > 1 ? 's' : ''} expired`, 'Insurance, PUC, fitness, permit, tax or licence: the vehicle should not run', 'FRN1');
    add('fleet_docs_due', 'warn', s.renewals.due, `${s.renewals.due} fleet document${s.renewals.due > 1 ? 's' : ''} to renew within 30 days`, 'See Documents and Renewals', 'FRN1');
    add('fleet_service_overdue', 'warn', s.service.overdue, `${s.service.overdue} vehicle service${s.service.overdue > 1 ? 's' : ''} overdue`, 'By km or days since the last service', 'FSV1');
    add('fleet_unsafe', 'error', s.defects.unsafe, `${s.defects.unsafe} vehicle${s.defects.unsafe > 1 ? 's' : ''} reported unsafe by drivers`, 'Open a job card before it runs again', 'FJC1');
    add('fleet_fuel_flags', 'info', s.fuel.flagged, `${s.fuel.flagged} fuel fill${s.fuel.flagged > 1 ? 's' : ''} to check (30 days)`, 'Low mileage, odometer or tank size', 'FMI1');
    add('fleet_challans', 'warn', s.challans.unpaid, `${s.challans.unpaid} traffic challan${s.challans.unpaid > 1 ? 's' : ''} unpaid`, `₹${Math.round(s.challans.amount).toLocaleString('en-IN')}`, 'FCH1');
    return out; }));
}
