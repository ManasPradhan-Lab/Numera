// SFC-01..02 Shop floor: production, rejection and machine time entered by machine and shift (SFC-01), booked as production
// against the production order; OEE = availability x performance x quality by machine, shift, item and day (SFC-02).
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';
import { explode, loadBom } from './manufacturing.ts';

const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const pct = (n: number | null) => n == null ? null : Math.round(n * 1000) / 10;
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const DOWN_REASONS = ['Breakdown', 'Changeover / setup', 'No material', 'No operator', 'Power cut', 'Quality hold', 'Tool change', 'Planned maintenance', 'Other'];
export const REJECT_REASONS = ['Dimension out', 'Surface defect', 'Material defect', 'Setting piece', 'Wrong assembly', 'Other'];

/** Minutes of a shift less its break; a shift ending after midnight runs into the next day. */
export function shiftMinutes(starts: string, ends: string, breakMin: number) {
  const m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5); let d = m(ends) - m(starts); if (d <= 0) d += 1440; return Math.max(0, d - breakMin);
}
/** OEE of a set of entries: availability = run / planned, performance = ideal time for the pieces made / run (capped at 100%), quality = good / all made. */
export function oee(rows: { planned_min: number; down_min: number; ideal_per_hour: number; good_qty: number; reject_qty: number }[]) {
  const planned = rows.reduce((a, r) => a + r.planned_min, 0), down = rows.reduce((a, r) => a + r.down_min, 0), run = planned - down;
  const ideal = rows.reduce((a, r) => a + (r.good_qty + r.reject_qty) * 60 / r.ideal_per_hour, 0);
  const good = r3(rows.reduce((a, r) => a + r.good_qty, 0)), rej = r3(rows.reduce((a, r) => a + r.reject_qty, 0));
  const A = planned ? run / planned : null, P = run ? Math.min(1, ideal / run) : null, Q = good + rej ? good / (good + rej) : null;
  return { entries: rows.length, planned_min: planned, down_min: down, run_min: run, good, rejected: rej, availability: pct(A), performance: pct(P), quality: pct(Q), oee: A != null && P != null && Q != null ? pct(A * P * Q) : null,
    speed_loss_min: Math.max(0, Math.round(run - ideal)) };
}

export function registerShopfloor(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  const nextNo = async (c: string) => `FE/${String(+(await db.query(`select coalesce(max((regexp_match(number, '(\\d+)$'))[1]::int), 0) n from floor_entry where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0')}`;

  app.get('/api/shopfloor/setup', h(async (req) => { const c = companyOf(req);
    const machines = (await db.query(`select id, code, name, hours_per_day::float hours_per_day, location from machine where company_id = $1 and status <> 'scrapped' order by code`, [c]).catch(() => ({ rows: [] }))).rows;
    const shifts = (await db.query(`select id, code, name, to_char(starts,'HH24:MI') starts, to_char(ends,'HH24:MI') ends, break_min from shift where company_id = $1 and is_active order by starts`, [c])).rows.map((s: any) => ({ ...s, minutes: shiftMinutes(s.starts, s.ends, s.break_min) }));
    const orders = (await db.query(`select o.id, o.number, o.item_id, i.name item, i.uqc, o.qty::float qty, to_char(o.date,'YYYY-MM-DD') date from production_order o join item i on i.id = o.item_id where o.company_id = $1 and o.status = 'open' order by o.date, o.number`, [c])).rows;
    const items = (await db.query(`select distinct i.id, i.name, i.uqc from bom b join item i on i.id = b.item_id where b.company_id = $1 and b.is_active order by i.name`, [c])).rows;
    const rates = (await db.query(`select r.machine_id, r.item_id, i.name item, m.code machine, r.ideal_per_hour::float ideal_per_hour from machine_rate r join item i on i.id = r.item_id join machine m on m.id = r.machine_id where r.company_id = $1 order by m.code, i.name`, [c])).rows;
    return { machines, shifts, orders, items, rates, down_reasons: DOWN_REASONS, reject_reasons: REJECT_REASONS }; }));
  app.put('/api/shopfloor/rates', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {}; const v = +b.ideal_per_hour;
    const ok = (await db.query(`select (select count(*) from machine where id = $1 and company_id = $3) + (select count(*) from item where id = $2 and company_id = $3) n`, [b.machine_id, b.item_id, c]).catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n;
    if (+ok !== 2) throw new Bad('Choose the machine and the item');
    if (!b.ideal_per_hour) { await db.query(`delete from machine_rate where machine_id = $1 and item_id = $2`, [b.machine_id, b.item_id]); return { ok: true }; }
    if (!(v > 0)) throw new Bad('Give the ideal output per hour');
    await db.query(`insert into machine_rate (company_id, machine_id, item_id, ideal_per_hour) values ($1,$2,$3,$4) on conflict (machine_id, item_id) do update set ideal_per_hour = excluded.ideal_per_hour`, [c, b.machine_id, b.item_id, v]);
    await audit(db, req, 'machine_rate', b.machine_id, 'update', null, { item_id: b.item_id, ideal_per_hour: v }); return { ok: true }; }));

  const entries = async (c: string, f: { from?: string; to?: string; machine_id?: string; id?: string; all?: boolean }) => {
    const w: string[] = ['e.company_id = $1']; const p: any[] = [c];
    if (f.id) { p.push(f.id); w.push(`e.id = $${p.length}`); }
    if (f.from) { p.push(f.from); w.push(`e.date >= $${p.length}`); } if (f.to) { p.push(f.to); w.push(`e.date <= $${p.length}`); }
    if (f.machine_id) { p.push(f.machine_id); w.push(`e.machine_id = $${p.length}`); } if (!f.all && !f.id) w.push(`e.status = 'posted'`);
    return (await db.query(`select e.id, e.number, to_char(e.date,'YYYY-MM-DD') date, e.shift_id, s.code shift, e.machine_id, m.code machine, m.name machine_name, e.item_id, i.name item, i.uqc, e.production_order_id, o.number order_no,
        e.operator, e.planned_min, e.downtime, e.down_min, e.ideal_per_hour::float ideal_per_hour, e.good_qty::float good_qty, e.reject_qty::float reject_qty, e.rejects, e.stock_doc_id, sd.number stock_doc, e.status, e.cancel_reason, e.note
      from floor_entry e join machine m on m.id = e.machine_id join item i on i.id = e.item_id left join shift s on s.id = e.shift_id left join production_order o on o.id = e.production_order_id left join stock_doc sd on sd.id = e.stock_doc_id
      where ${w.join(' and ')} order by e.date desc, s.code nulls last, m.code`, p)).rows.map((e: any) => ({ ...e, ...oee([e]) })); };
  app.get('/api/shopfloor/entries', h(async (req) => { const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -6);
    return entries(companyOf(req), { from, to, machine_id: q.machine_id || undefined, all: q.all === '1' }); }));

  app.post('/api/shopfloor/entries', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const b: any = req.body || {};
    if (!isDate(b.date)) throw new Bad('Give the date'); if (b.date > todayIst()) throw new Bad('The date is still ahead');
    const m = (await db.query(`select id, code, hours_per_day::float hpd from machine where id = $1 and company_id = $2`, [b.machine_id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!m) throw new Bad('Choose the machine');
    const s = b.shift_id ? (await db.query(`select id, to_char(starts,'HH24:MI') starts, to_char(ends,'HH24:MI') ends, break_min from shift where id = $1 and company_id = $2`, [b.shift_id, c]).catch(() => ({ rows: [] }))).rows[0] : null; if (b.shift_id && !s) throw new Bad('Choose the shift');
    let order: any = null; if (b.production_order_id) { order = (await db.query(`select id, number, item_id, bom_id, status, to_char(date,'YYYY-MM-DD') date from production_order where id = $1 and company_id = $2`, [b.production_order_id, c]).catch(() => ({ rows: [] }))).rows[0];
      if (!order) throw new Bad('Choose the production order'); if (order.status !== 'open') throw new Bad(`${order.number} is ${order.status}`); if (b.date < order.date) throw new Bad(`Production cannot be dated before ${order.number}`); }
    const item = order?.item_id ?? b.item_id; if (!item || !(await db.query(`select 1 from item where id = $1 and company_id = $2`, [item, c]).catch(() => ({ rowCount: 0 }))).rowCount) throw new Bad('Choose the item made');
    const planned = b.planned_min ? Math.round(+b.planned_min) : s ? shiftMinutes(s.starts, s.ends, s.break_min) : Math.round(m.hpd * 60);
    if (!(planned > 0 && planned <= 1440)) throw new Bad('Planned time is 1 to 1440 minutes');
    const downtime = (Array.isArray(b.downtime) ? b.downtime : []).map((d: any) => ({ reason: str(d?.reason, 60), minutes: Math.round(+d?.minutes || 0), note: str(d?.note, 120) || null })).filter((d: any) => d.minutes > 0);
    if (downtime.some((d: any) => !d.reason)) throw new Bad('Give the reason for each stoppage');
    const down = downtime.reduce((a: number, d: any) => a + d.minutes, 0); if (down > planned) throw new Bad(`Stoppages (${down} min) are more than the planned time (${planned} min)`);
    const good = r3(+b.good_qty || 0), rej = r3(+b.reject_qty || 0); if (good < 0 || rej < 0) throw new Bad('Quantities cannot be below nil'); if (!(good + rej > 0) && down < planned) throw new Bad('Give the good and rejected quantity'); if (good + rej > 0 && down >= planned) throw new Bad('Pieces were made, so the machine ran: stoppages must be less than the planned time');
    const rejects = (Array.isArray(b.rejects) ? b.rejects : []).map((d: any) => ({ reason: str(d?.reason, 60), qty: r3(+d?.qty || 0) })).filter((d: any) => d.qty > 0);
    if (rejects.length && Math.abs(rejects.reduce((a: number, d: any) => a + d.qty, 0) - rej) > 0.0005) throw new Bad(`Rejection reasons add to ${r3(rejects.reduce((a: number, d: any) => a + d.qty, 0))}, not ${rej}`);
    const ideal = +b.ideal_per_hour > 0 ? +b.ideal_per_hour : (await db.query(`select ideal_per_hour::float v from machine_rate where machine_id = $1 and item_id = $2`, [m.id, item])).rows[0]?.v;
    if (!(ideal > 0)) throw new Bad('Set the ideal output per hour for this machine and item');
    if ((await db.query(`select 1 from floor_entry where machine_id = $1 and date = $2 and coalesce(shift_id, '00000000-0000-0000-0000-000000000000') = coalesce($3::uuid, '00000000-0000-0000-0000-000000000000') and item_id = $4 and status = 'posted'`, [m.id, b.date, s?.id ?? null, item])).rowCount)
      throw new Bad('This machine, shift and item already has an entry for the day: cancel it to enter again', 409);
    // Book the production: materials for everything made (good and rejected), goods in for the good pieces.
    let sd: any = null;
    if (order && good + rej > 0) { const bom = await loadBom(db, c, order.bom_id); const plan = await explode(db, c, bom, good + rej, b.date, null);
      // All pieces rejected: nothing produced, so the material goes out as a plain consumption journal.
      sd = await call(req, 'POST', '/api/stock/journals', { date: b.date, production_order_id: good > 0 ? order.id : undefined, narration: `Floor entry ${m.code} by ${str(b.operator, 60) || 'operator'}: good ${good}, rejected ${rej}`,
        consume: plan.consume.map((x: any) => ({ item_id: x.item_id, qty: x.qty })), produce: plan.produce.filter((x: any) => x.kind !== 'main' || good > 0).map((x: any) => x.kind === 'main' ? { item_id: x.item_id, qty: good } : { item_id: x.item_id, qty: x.qty, fixed_rate: x.fixed_rate }) }); }
    for (let k = 0; k < 5; k++) { const number = await nextNo(c);
      const r = await db.query(`insert into floor_entry (company_id, number, date, shift_id, machine_id, item_id, production_order_id, operator, planned_min, downtime, down_min, ideal_per_hour, good_qty, reject_qty, rejects, stock_doc_id, note, created_by)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) on conflict (company_id, number) do nothing returning id`,
        [c, number, b.date, s?.id ?? null, m.id, item, order?.id ?? null, str(b.operator, 60) || null, planned, JSON.stringify(downtime), down, ideal, good, rej, JSON.stringify(rejects), sd?.id ?? null, str(b.note, 300) || null, req.user?.id ?? null]).catch(async e => {
          if (sd) await call(req, 'POST', `/api/stock/journals/${sd.id}/cancel`, { reason: 'Floor entry not saved' }).catch(() => null); throw e; });
      if (r.rowCount) { await audit(db, req, 'floor_entry', r.rows[0].id, 'insert', null, { number, machine: m.code, good, rejected: rej, stock_doc: sd?.number ?? null });
        return { id: r.rows[0].id, number, stock_doc: sd?.number ?? null, ...oee([{ planned_min: planned, down_min: down, ideal_per_hour: ideal, good_qty: good, reject_qty: rej }]) }; } }
    throw new Bad('Could not number the entry', 409); }));
  app.post('/api/shopfloor/entries/:id/cancel', h(async (req) => { mustEdit(req, 'inv'); const c = companyOf(req); const e = (await entries(c, { id: req.params.id }).catch(() => []))[0]; if (!e) throw new Bad('No entry like that', 404);
    if (e.status !== 'posted') throw new Bad('Already cancelled'); const why = str(req.body?.reason); if (!why) throw new Bad('Give the reason');
    // Mark the entry first: the stock journal refuses to cancel while a posted floor entry holds it.
    const r = await db.query(`update floor_entry set status = 'cancelled', cancel_reason = $2 where id = $1 and status = 'posted'`, [e.id, why]); if (!r.rowCount) throw new Bad('Already cancelled', 409);
    if (e.stock_doc_id) try { await call(req, 'POST', `/api/stock/journals/${e.stock_doc_id}/cancel`, { reason: `Floor entry ${e.number} cancelled: ${why}` }); }
      catch (x) { await db.query(`update floor_entry set status = 'posted', cancel_reason = null where id = $1`, [e.id]); throw x; } await audit(db, req, 'floor_entry', e.id, 'cancel', null, { reason: why }); return { ok: true }; }));

  // ---------- SFC-02 OEE ----------
  app.get('/api/shopfloor/oee', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -29);
    const rows = await entries(c, { from, to, machine_id: q.machine_id || undefined });
    const group = (key: (r: any) => string, label: (r: any) => string) => { const m = new Map<string, any[]>(); for (const r of rows) { const k = key(r); m.set(k, [...(m.get(k) ?? []), r]); }
      return [...m.entries()].map(([k, rs]) => ({ key: k, label: label(rs[0]), ...oee(rs) })); };
    const losses = new Map<string, number>(); for (const r of rows) for (const d of r.downtime) losses.set(d.reason, (losses.get(d.reason) ?? 0) + d.minutes);
    const rejects = new Map<string, number>(); for (const r of rows) { const named = r.rejects.reduce((a: number, x: any) => a + x.qty, 0); for (const x of r.rejects) rejects.set(x.reason, r3((rejects.get(x.reason) ?? 0) + x.qty)); if (r.reject_qty - named > 0.0005) rejects.set('Not given', r3((rejects.get('Not given') ?? 0) + r.reject_qty - named)); }
    const breakdowns = (await db.query(`select m.code, count(*)::int jobs, coalesce(sum(extract(epoch from (coalesce(j.finished_at, now() at time zone 'Asia/Kolkata') - j.reported_at)) / 60), 0)::int minutes
      from maint_job j join machine m on m.id = j.machine_id where j.company_id = $1 and j.kind = 'breakdown' and j.status <> 'cancelled' and j.reported_at::date between $2 and $3 group by m.code order by m.code`, [c, from, to]).catch(() => ({ rows: [] }))).rows;
    return { from, to, total: oee(rows), machines: group(r => r.machine_id, r => `${r.machine} ${r.machine_name}`), shifts: group(r => r.shift_id ?? '-', r => r.shift ?? 'No shift'), items: group(r => r.item_id, r => r.item),
      days: group(r => r.date, r => r.date).sort((a, b) => a.key.localeCompare(b.key)),
      downtime: [...losses.entries()].map(([reason, minutes]) => ({ reason, minutes })).sort((a, b) => b.minutes - a.minutes),
      rejects: [...rejects.entries()].map(([reason, qty]) => ({ reason, qty })).sort((a, b) => b.qty - a.qty), breakdowns }; }));
}
