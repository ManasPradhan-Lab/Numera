// RNT-03 Deliveries to site and RNT-04 Returns and inspection. Goods go out on a rental delivery challan (RDC/…): a
// movement for hire, not a sale, so no invoice and no stock sold; numbered units are picked one by one and their hour
// meter noted. They come back on a return note (RRN/…), in part or in full, with each unit's meter and the condition
// (OK, needs cleaning, damaged, missing). Damaged units go to repair; missing ones are written off and charged at the
// replacement value unless another charge is given. Late days and extra meter hours are worked out for the bill (RNT-06).
// A broken unit can be swapped for another the same day; the swap is charged once for that day.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from '../routes/common.ts';
import { rentSettings } from './items.ts';
import { diffDays, hireDays, isDate, r2, ymd } from './calc.ts';

const isUuid = (v: any) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
export const CONDITIONS: Record<string, string> = { ok: 'OK', clean: 'Needs cleaning', damaged: 'Damaged', missing: 'Missing' };

/** Lines of a booking with what is out now and which units are out. */
export async function onHire(db: pg.Pool | pg.PoolClient, booking: string) {
  const lines = (await db.query(`select bl.id, bl.line_no, bl.rent_item_id, i.name item, i.code, i.track, i.uqc, bl.qty::float qty, bl.period, bl.rate::float rate,
      i.replacement_value::float replacement_value, i.hours_per_day::float hours_per_day,
      coalesce((select sum(ml.qty) from rent_move_line ml join rent_move m on m.id = ml.move_id where ml.line_id = bl.id and m.kind = 'out'), 0)::float delivered,
      coalesce((select sum(ml.qty) from rent_move_line ml join rent_move m on m.id = ml.move_id where ml.line_id = bl.id and m.kind = 'in'), 0)::float returned
    from rent_booking_line bl join rent_item i on i.id = bl.rent_item_id where bl.booking_id = $1 order by bl.line_no`, [booking])).rows;
  for (const l of lines) {
    l.on_hire = r2(l.delivered - l.returned);
    // a unit is out on this line when its last movement on the line was out
    l.units = l.track === 'unit' ? (await db.query(`select distinct on (ml.unit_id) ml.unit_id id, u.unit_no, m.kind, to_char(m.date,'YYYY-MM-DD') since, ml.meter::float meter_out
        from rent_move_line ml join rent_move m on m.id = ml.move_id join rent_unit u on u.id = ml.unit_id where ml.line_id = $1 order by ml.unit_id, m.date desc, m.created_at desc`, [l.id])).rows.filter((u: any) => u.kind === 'out') : [];
  }
  return lines;
}

/** Sales staff and the yard (store role, the phone app's Hire tab) send and take back goods. */
const mayMove = (req: any) => { if (!['owner', 'accountant', 'sales', 'store'].includes(req.user?.role || '')) throw new Bad('Your role can view but not change this', 403); };
export function registerRentMoves(app: FastifyInstance, db: pg.Pool) {
  const nextNo = async (cl: pg.PoolClient, c: string, prefix: string) => prefix + String(+(await cl.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from rent_move where company_id = $1 and number like $2`, [c, prefix + '%'])).rows[0].n + 1).padStart(4, '0');
  const tx = async <T>(fn: (cl: pg.PoolClient) => Promise<T>) => { const cl = await db.connect(); try { await cl.query('begin'); const r = await fn(cl); await cl.query('commit'); return r; } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); } };
  const bookingOf = async (c: string, id: string) => { const b = isUuid(id) && (await db.query(`select b.*, to_char(b.start_on,'YYYY-MM-DD') s, to_char(b.end_on,'YYYY-MM-DD') e, l.name customer from rent_booking b join ledger l on l.id = b.ledger_id where b.id = $1 and b.company_id = $2`, [id, c])).rows[0]; if (!b) throw new Bad('No such booking', 404); return b; };
  const head = (b: any) => { const date = b.date ?? todayIst(); if (!isDate(date)) throw new Bad('Give the date'); const charge = Number(b.charge || 0); if (!(charge >= 0)) throw new Bad('Transport charge must be 0 or more');
    const ewb = str(b.ewb_no, 12).replace(/\s/g, ''); if (ewb && !/^\d{12}$/.test(ewb)) throw new Bad('An e-way bill number has 12 digits');
    return { date, vehicle: str(b.vehicle, 20).toUpperCase() || null, driver: str(b.driver, 80) || null, ewb_no: ewb || null, charge: r2(charge), received_by: str(b.received_by, 80) || null, notes: str(b.notes, 500) || null }; };
  const insertMove = async (cl: pg.PoolClient, req: any, c: string, booking: string, kind: 'out' | 'in', hd: any, swap = false) =>
    (await cl.query(`insert into rent_move (company_id, booking_id, number, kind, date, vehicle, driver, ewb_no, charge, received_by, notes, created_by, swap) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id, number`,
      [c, booking, await nextNo(cl, c, kind === 'out' ? 'RDC/' : 'RRN/'), kind, hd.date, hd.vehicle, hd.driver, hd.ewb_no, hd.charge, hd.received_by, hd.notes, req.user?.id ?? null, swap])).rows[0];

  /** Goods out: checks units free and quantity within the booking, writes the challan, puts units on hire. */
  const deliver = async (cl: pg.PoolClient, req: any, c: string, b: any, hd: any, want: any[], swap = false) => {
    const lines = await onHire(cl, b.id); const out: { line: any; qty: number; unit?: any }[] = [];
    for (const w of want) {
      const l = lines.find(x => x.id === w.line_id); if (!l) throw new Bad('Choose lines of this booking');
      if (l.track === 'unit') {
        const ids: string[] = [...new Set<string>((Array.isArray(w.unit_ids) ? w.unit_ids : []).map(String))]; if (!ids.length) continue;
        if (l.on_hire + ids.length > l.qty + 1e-9) throw new Bad(`${l.item}: booked ${l.qty}, ${l.on_hire} already out`);
        for (const u of ids) { const x = isUuid(u) && (await cl.query(`select id, unit_no, status, meter::float meter, to_char(hired_until,'YYYY-MM-DD') hu from rent_unit where id = $1 and company_id = $2 and rent_item_id = $3 for update`, [u, c, l.rent_item_id])).rows[0];
          if (!x) throw new Bad(`${l.item}: choose its units`); if (x.status !== 'available') throw new Bad(`Unit ${x.unit_no} is ${x.status === 'on_rent' ? 'on hire' : x.status === 'repair' ? 'in repair' : 'retired'}`, 409);
          if (x.hu && x.hu < hd.date) throw new Bad(`Unit ${x.unit_no} went back to its owner on ${x.hu}`, 409);
          out.push({ line: l, qty: 1, unit: x }); l.on_hire += 1; }
      } else { const q = Number(w.qty || 0); if (!q) continue; if (!(q > 0)) throw new Bad(`${l.item}: quantity must be more than 0`);
        if (l.on_hire + q > l.qty + 1e-9) throw new Bad(`${l.item}: booked ${l.qty}, ${l.on_hire} already out; send at most ${r2(l.qty - l.on_hire)}`);
        out.push({ line: l, qty: q }); l.on_hire += q; }
    }
    if (!out.length) throw new Bad('Give what goes out (units or quantity)');
    const m = await insertMove(cl, req, c, b.id, 'out', hd, swap);
    for (const o of out) { await cl.query(`insert into rent_move_line (move_id, line_id, unit_id, qty, meter) values ($1,$2,$3,$4,$5)`, [m.id, o.line.id, o.unit?.id ?? null, o.qty, o.unit ? o.unit.meter : null]);
      if (o.unit) await cl.query(`update rent_unit set status = 'on_rent' where id = $1`, [o.unit.id]); }
    await cl.query(`update rent_booking set status = 'active' where id = $1 and status = 'confirmed'`, [b.id]);
    return { ...m, lines: out.length };
  };

  /** Goods back: quantity within what is out, meter and condition per unit, charges; damaged to repair, missing written off. */
  const takeBack = async (cl: pg.PoolClient, req: any, c: string, b: any, hd: any, want: any[], swap = false) => {
    const lines = await onHire(cl, b.id); const back: any[] = [];
    for (const w of want) {
      const l = lines.find(x => x.id === w.line_id); if (!l) throw new Bad('Choose lines of this booking');
      const cond = CONDITIONS[w.condition] ? w.condition : 'ok'; const given = w.charge === '' || w.charge == null ? null : Number(w.charge); if (given != null && !(given >= 0)) throw new Bad(`${l.item}: charge must be 0 or more`);
      if (l.track === 'unit') { if (!w.unit_id) continue; const u = l.units.find((x: any) => x.id === w.unit_id); if (!u) throw new Bad(`${l.item}: that unit is not out on this booking`);
        if (u.since > hd.date) throw new Bad(`Unit ${u.unit_no} went out on ${u.since}: it cannot come back before`);
        const meter = w.meter === '' || w.meter == null ? null : Number(w.meter); if (meter != null && u.meter_out != null && meter < u.meter_out) throw new Bad(`Unit ${u.unit_no}: meter ${meter} is below ${u.meter_out} when it went out`);
        back.push({ line: l, qty: 1, unit: u, meter, hours: meter != null && u.meter_out != null ? r2(meter - u.meter_out) : null, cond, charge: given ?? (cond === 'missing' ? +(l.replacement_value || 0) : 0), note: str(w.note, 300) || null });
        l.units = l.units.filter((x: any) => x.id !== u.id); l.on_hire -= 1;
      } else { const q = Number(w.qty || 0); if (!q) continue; if (!(q > 0)) throw new Bad(`${l.item}: quantity must be more than 0`);
        if (q > l.on_hire + 1e-9) throw new Bad(`${l.item}: only ${l.on_hire} out`);
        back.push({ line: l, qty: q, cond, charge: given ?? (cond === 'missing' ? r2(q * (l.replacement_value || 0)) : 0), note: str(w.note, 300) || null }); l.on_hire -= q; }
    }
    if (!back.length) throw new Bad('Give what came back');
    for (const x of back) if (x.cond === 'damaged' && !x.note) throw new Bad(`${x.line.item}: say what is damaged`);
    const first = (await cl.query(`select to_char(min(date),'YYYY-MM-DD') d from rent_move where booking_id = $1 and kind = 'out'`, [b.id])).rows[0].d;
    if (first && hd.date < first) throw new Bad(`Goods first went out on ${first}`);
    const m = await insertMove(cl, req, c, b.id, 'in', hd, swap);
    for (const x of back) {
      await cl.query(`insert into rent_move_line (move_id, line_id, unit_id, qty, meter, condition, charge, note, hours) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [m.id, x.line.id, x.unit?.id ?? null, x.qty, x.meter ?? null, x.cond, r2(x.charge), x.note, x.hours ?? null]);
      if (x.unit) await cl.query(`update rent_unit set status = $2, meter = coalesce($3, meter), notes = case when $4::text is null then notes else $4 end where id = $1`,
        [x.unit.id, x.cond === 'damaged' ? 'repair' : x.cond === 'missing' ? 'retired' : 'available', x.meter, x.cond === 'missing' ? `Lost on hire ${b.number}` : x.cond === 'damaged' ? `Damaged on hire ${b.number}: ${x.note}` : null]);
    }
    const left = lines.reduce((a, l) => a + l.on_hire, 0);
    if (left <= 1e-9 && !swap) await cl.query(`update rent_booking set status = 'returned' where id = $1 and status = 'active'`, [b.id]);
    const late = Math.max(0, diffDays(b.e, hd.date));
    return { ...m, late_days: late, charges: r2(back.reduce((a, x) => a + x.charge, 0)), all_back: left <= 1e-9 };
  };

  app.get('/api/rent/to-deliver', h(async (req) => { const c = companyOf(req); const T = todayIst();
    const rows = (await db.query(`select b.id, b.number, b.status, l.name customer, b.site, b.site_address, to_char(b.start_on,'YYYY-MM-DD') start_on, to_char(b.end_on,'YYYY-MM-DD') end_on
      from rent_booking b join ledger l on l.id = b.ledger_id where b.company_id = $1 and b.status in ('confirmed','active') order by b.start_on`, [c])).rows;
    const out = [];
    for (const b of rows) { const lines = await onHire(db, b.id); const pending = lines.filter(l => l.delivered < l.qty - 1e-9).map(l => ({ item: l.item, qty: r2(l.qty - l.delivered) }));
      const onH = lines.reduce((a, l) => a + l.on_hire, 0); b.pending = pending; b.on_hire = onH; b.due = b.start_on <= T; b.overdue_days = b.status === 'active' && onH > 0 && b.end_on < T ? diffDays(b.end_on, T) : 0;
      out.push(b); }
    return out; }));
  app.get('/api/rent/bookings/:id/on-hire', h(async (req) => { const c = companyOf(req); const b = await bookingOf(c, (req.params as any).id);
    const free = (await db.query(`select u.id, u.unit_no, u.rent_item_id, u.meter::float meter, g.name depot from rent_unit u left join godown g on g.id = u.godown_id
      where u.company_id = $1 and u.status = 'available' and (u.hired_until is null or u.hired_until >= $2) and u.rent_item_id in (select rent_item_id from rent_booking_line where booking_id = $3) order by u.unit_no`, [c, todayIst(), b.id])).rows;
    return { id: b.id, number: b.number, status: b.status, customer: b.customer, site: b.site, start_on: b.s, end_on: b.e, lines: await onHire(db, b.id), free_units: free }; }));
  app.post('/api/rent/bookings/:id/deliver', h(async (req) => { mayMove(req); const c = companyOf(req); const b = await bookingOf(c, (req.params as any).id); const body: any = req.body || {};
    if (!['confirmed', 'active'].includes(b.status)) throw new Bad(b.status === 'quote' || b.status === 'hold' ? 'Confirm the booking first' : `This booking is ${b.status}`, 409);
    const hd = head(body); if (hd.date < b.s) throw new Bad(`The hire starts on ${b.s}: change the booking's dates to send earlier`); if (hd.date > b.e) throw new Bad(`The hire ended on ${b.e}: extend it first`);
    const r = await tx(cl => deliver(cl, req, c, b, hd, Array.isArray(body.lines) ? body.lines : []));
    await audit(db, req, 'rent_move', r.id, 'insert', null, { booking: b.number, kind: 'out', ...hd, lines: body.lines }); return r; }));
  app.post('/api/rent/bookings/:id/return', h(async (req) => { mayMove(req); const c = companyOf(req); const b = await bookingOf(c, (req.params as any).id); const body: any = req.body || {};
    if (b.status !== 'active') throw new Bad('Nothing is out on this booking', 409); const hd = head(body); if (hd.date > todayIst()) throw new Bad('A return cannot be dated in the future');
    const r = await tx(cl => takeBack(cl, req, c, b, hd, Array.isArray(body.lines) ? body.lines : []));
    await audit(db, req, 'rent_move', r.id, 'insert', null, { booking: b.number, kind: 'in', ...hd, lines: body.lines }); return r; }));
  app.post('/api/rent/bookings/:id/swap', h(async (req) => { mayMove(req); const c = companyOf(req); const b = await bookingOf(c, (req.params as any).id); const body: any = req.body || {};
    if (b.status !== 'active') throw new Bad('Nothing is out on this booking', 409); const hd = head(body); if (hd.date > todayIst()) throw new Bad('A swap cannot be dated in the future');
    const why = str(body.reason, 300); if (!why) throw new Bad('Say why the unit is swapped');
    const lines = await onHire(db, b.id); const l = lines.find(x => x.units.some((u: any) => u.id === body.out_unit_id)); if (!l) throw new Bad('Choose the unit coming back');
    const r = await tx(async cl => { const back = await takeBack(cl, req, c, b, { ...hd, notes: `Swap: ${why}` }, [{ line_id: l.id, unit_id: body.out_unit_id, meter: body.meter, condition: body.condition || 'damaged', note: why, charge: body.charge ?? 0 }], true);
      const out = await deliver(cl, req, c, b, { ...hd, notes: `Swap for unit back on ${back.number}` }, [{ line_id: l.id, unit_ids: [body.in_unit_id] }], true); return { back: back.number, out: out.number }; });
    await audit(db, req, 'rent_move', b.id, 'insert', null, { booking: b.number, swap: r, reason: why }); return r; }));

  app.get('/api/rent/moves', h(async (req) => { const c = companyOf(req); const k = (req.query as any).kind;
    return (await db.query(`select m.id, m.number, m.kind, to_char(m.date,'YYYY-MM-DD') date, m.swap, b.id booking_id, b.number booking, l.name customer, b.site, m.vehicle, m.driver, m.ewb_no, m.charge::float charge,
        (select string_agg(i.name || ' × ' || trim(to_char(x.q, 'FM999999990.###')), ', ') from (select bl.rent_item_id, sum(ml.qty) q from rent_move_line ml join rent_booking_line bl on bl.id = ml.line_id where ml.move_id = m.id group by 1) x join rent_item i on i.id = x.rent_item_id) items,
        (select coalesce(sum(ml.charge), 0) from rent_move_line ml where ml.move_id = m.id)::float damage,
        (select string_agg(distinct ml.condition, ',') from rent_move_line ml where ml.move_id = m.id and ml.condition in ('damaged','missing')) issues
      from rent_move m join rent_booking b on b.id = m.booking_id join ledger l on l.id = b.ledger_id where m.company_id = $1 and ($2::text is null or m.kind = $2) order by m.date desc, m.created_at desc limit 500`, [c, ['in', 'out'].includes(k) ? k : null])).rows; }));
  // printable challan / return note
  app.get('/api/rent/moves/:id', h(async (req) => { const c = companyOf(req); const id = (req.params as any).id;
    const m = isUuid(id) && (await db.query(`select m.id, m.number, m.kind, to_char(m.date,'YYYY-MM-DD') date, m.vehicle, m.driver, m.ewb_no, m.charge::float charge, m.received_by, m.notes, m.swap,
        b.number booking, b.site, b.site_address, b.site_state, s.name site_state_name, to_char(b.end_on,'YYYY-MM-DD') end_on, l.name customer, l.gstin, l.state_code, co.name company, co.address company_address, (select g.gstin from gst_registration g where g.company_id = m.company_id and g.valid_from <= m.date and (g.valid_to is null or g.valid_to >= m.date) order by g.valid_from limit 1) company_gstin
      from rent_move m join rent_booking b on b.id = m.booking_id join ledger l on l.id = b.ledger_id join company co on co.id = m.company_id left join state s on s.code = b.site_state where m.id = $1 and m.company_id = $2`, [id, c])).rows[0];
    if (!m) throw new Bad('No such challan or return note', 404);
    m.lines = (await db.query(`select i.name item, i.sac, i.uqc, u.unit_no, u.serial_no, ml.qty::float qty, ml.meter::float meter, ml.hours::float hours, ml.condition, ml.charge::float charge, ml.note,
        coalesce(i.replacement_value, 0)::float * ml.qty::float value
      from rent_move_line ml join rent_booking_line bl on bl.id = ml.line_id join rent_item i on i.id = bl.rent_item_id left join rent_unit u on u.id = ml.unit_id where ml.move_id = $1 order by bl.line_no, u.unit_no`, [m.id])).rows;
    m.value = r2(m.lines.reduce((a: number, l: any) => a + l.value, 0)); m.ewb_needed = m.kind === 'out' && m.value > 50000 && !m.ewb_no;
    return m; }));
}

/** Days and extra meter hours of one returned unit, for the bill. */
export const extraHours = (hours: number | null, hoursPerDay: number | null, days: number) => hours != null && hoursPerDay ? Math.max(0, r2(hours - hoursPerDay * days)) : 0;
export const unitDays = (out: string, back: string, countLast: boolean) => hireDays(out, back, countLast);
export { ymd };
