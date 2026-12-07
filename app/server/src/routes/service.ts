// SVC-01..04 Service and warranty: AMC and service contracts with preventive visits and billing by instalment (SVC-01), serial-wise warranty
// registered from sales or by hand (SVC-02), service tickets with cover worked out (warranty, AMC or chargeable), engineer visits, spares and
// customer sign-off, billed when chargeable (SVC-03), and customer complaints with root cause and corrective and preventive action (SVC-04).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';

const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const isStamp = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/.test(v) && !isNaN(Date.parse(v.replace(' ', 'T') + 'Z'));
const stamp = (v: string) => v.replace(' ', 'T').slice(0, 16);
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const nowIst = () => new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 16);
const hoursBetween = (a: string, b: string) => (Date.parse(b + 'Z') - Date.parse(a + 'Z')) / 36e5;
const addHours = (s: string, n: number) => new Date(Date.parse(s + 'Z') + n * 36e5).toISOString().slice(0, 16);
const addMonths = (d: string, n: number) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(dd, last))).toISOString().slice(0, 10); };
const dmy = (d: string) => d.split('-').reverse().join('-');

/** Response time by priority when the contract does not fix one (hours). */
export const SLA_HOURS: Record<string, number> = { critical: 4, high: 8, normal: 24, low: 72 };

/** Bill instalments of a contract: one for upfront, else one per quarter or month from the start; the amount split evenly, the last taking the paise. */
export function billPeriods(from: string, to: string, billing: string, value: number) {
  const step = billing === 'monthly' ? 1 : billing === 'quarterly' ? 3 : 0; const out: { from: string; to: string; amount: number }[] = [];
  if (!step) return [{ from, to, amount: r2(value) }];
  for (let k = 0, s = from; s <= to; k++, s = addMonths(from, k * step)) { const e = addDays(addMonths(from, (k + 1) * step), -1); out.push({ from: s, to: e < to ? e : to, amount: 0 }); }
  const each = Math.floor(value / out.length * 100) / 100; out.forEach((p, i) => p.amount = i === out.length - 1 ? r2(value - each * (out.length - 1)) : each); return out;
}
/** Preventive visit dates spread evenly over the contract: the middle of each equal slice. */
export function visitPlan(from: string, to: string, visits: number) {
  const len = days(from, to) + 1; return Array.from({ length: Math.max(0, visits) }, (_, k) => addDays(from, Math.floor((k + 0.5) * len / visits)));
}
/** State of a contract on a date. */
export function contractState(c: { status: string; from_date: string; to_date: string }, on: string) {
  if (c.status !== 'active') return c.status; if (on < c.from_date) return 'upcoming'; if (on > c.to_date) return 'expired'; return days(on, c.to_date) <= 30 ? 'expiring' : 'active';
}

export function registerService(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  const next = async (c: string, table: string, prefix: string, insert: (n: string) => Promise<string>) => {
    for (let k = 0; k < 5; k++) { const n = prefix + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from ${table} where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
      try { return { id: await insert(n), number: n }; } catch (e: any) { if (e.code !== '23505') throw e; } }
    throw new Bad('Could not number the document: try again', 409); };
  const customer = async (c: string, id: any) => { const r = id ? (await db.query(`select id, name from ledger where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0] : null; if (!r) throw new Bad('Choose the customer'); return r; };
  const item = async (c: string, id: any, service?: boolean) => { if (!id) return null; const r = (await db.query(`select id, name, is_service, sale_rate::float sale_rate, warranty_months from item where id = $1 and company_id = $2`, [id, c]).catch(() => ({ rows: [] }))).rows[0];
    if (!r) throw new Bad('No item like that'); if (service === true && !r.is_service) throw new Bad(`${r.name} is not a service item: bills need a service item`); return r; };

  // ---------- SVC-01 contracts ----------
  const contracts = async (c: string, id?: string) => {
    const rows = (await db.query(`select k.id, k.number, k.customer_id, l.name customer, k.kind, k.covers, to_char(k.from_date,'YYYY-MM-DD') from_date, to_char(k.to_date,'YYYY-MM-DD') to_date, k.value::float value,
        k.billing, k.item_id, k.visits, k.response_hours, k.status, k.note, (select number from service_contract p where p.id = k.renewed_from) renewed_from,
        coalesce((select json_agg(json_build_object('from', to_char(b.period_from,'YYYY-MM-DD'), 'voucher_id', b.voucher_id, 'number', v.number)) from service_contract_bill b left join voucher v on v.id = b.voucher_id where b.contract_id = k.id and v.status <> 'cancelled'), '[]') bills,
        (select count(*)::int from service_ticket t where t.contract_id = k.id and t.kind = 'visit' and t.status in ('resolved','closed')) visits_done,
        (select count(*)::int from service_ticket t where t.contract_id = k.id and t.kind <> 'visit' and t.status <> 'cancelled') calls,
        (select coalesce(sum(t.spares_cost),0)::float from service_ticket t where t.contract_id = k.id and t.status <> 'cancelled') spares_cost
      from service_contract k join ledger l on l.id = k.customer_id where k.company_id = $1 ${id ? 'and k.id = $2' : ''} order by k.from_date desc, k.number desc`, id ? [c, id] : [c])).rows;
    const on = todayIst();
    return rows.map((k: any) => { const periods = billPeriods(k.from_date, k.to_date, k.billing, k.value).map(p => ({ ...p, bill: k.bills.find((b: any) => b.from === p.from) ?? null }));
      const plan = visitPlan(k.from_date, k.to_date, k.visits); const state = contractState(k, on);
      return { ...k, state, days_left: days(on, k.to_date), periods, billed: r2(periods.filter(p => p.bill).reduce((a, p) => a + p.amount, 0)), to_bill: periods.filter(p => !p.bill && p.from <= on && k.status !== 'cancelled').length,
        visit_plan: plan, next_visit: plan[k.visits_done] ?? null, visits_behind: plan.filter(d => d <= on).length - k.visits_done > 0 && ['active', 'expiring'].includes(state) }; }); };
  const contractOf = async (c: string, id: string) => { const k = (await contracts(c, id).catch(() => []))[0]; if (!k) throw new Bad('No contract like that', 404); return k; };
  app.get('/api/service/contracts', h(async (req) => contracts(companyOf(req))));
  app.get('/api/service/contracts/:id', h(async (req) => contractOf(companyOf(req), req.params.id)));
  const cleanContract = async (c: string, b: any) => {
    const cu = await customer(c, b.customer_id); if (!isDate(b.from_date) || !isDate(b.to_date)) throw new Bad('Give the contract period'); if (b.to_date < b.from_date) throw new Bad('The contract ends before it starts');
    const value = +b.value; if (!(value >= 0)) throw new Bad('Give the contract value'); const it = await item(c, b.item_id, value > 0 ? true : undefined); if (value > 0 && !it) throw new Bad('Choose the service item the bills use');
    const covers = (Array.isArray(b.covers) ? b.covers : []).filter((x: any) => x?.item_id).map((x: any) => ({ item_id: x.item_id, serial_no: str(x.serial_no)?.toUpperCase() || null, location: str(x.location) || null }));
    for (const x of covers) await item(c, x.item_id);
    return { cu, value, it, covers, kind: ['comprehensive', 'non_comprehensive', 'labour_only'].includes(b.kind) ? b.kind : 'comprehensive', billing: ['upfront', 'quarterly', 'monthly'].includes(b.billing) ? b.billing : 'upfront',
      visits: Math.max(0, Math.min(52, Math.round(+b.visits || 0))), response: +b.response_hours > 0 ? Math.round(+b.response_hours) : null }; };
  app.post('/api/service/contracts', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const x = await cleanContract(c, b);
    const r = await next(c, 'service_contract', 'AMC/', async n => (await db.query(`insert into service_contract (company_id, number, customer_id, kind, covers, from_date, to_date, value, billing, item_id, visits, response_hours, note, renewed_from, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning id`, [c, n, x.cu.id, x.kind, JSON.stringify(x.covers), b.from_date, b.to_date, x.value, x.billing, x.it?.id ?? null, x.visits, x.response, str(b.note) || null, b.renewed_from || null, req.user?.id])).rows[0].id);
    await audit(db, req, 'service_contract', r.id, 'insert', null, { number: r.number, customer: x.cu.name, value: x.value }); return r; }));
  // Bill the instalments due up to a date (billed in advance at the start of each period) as one sales invoice.
  app.post('/api/service/contracts/:id/bill', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = await contractOf(c, req.params.id); const b: any = req.body || {};
    if (k.status === 'cancelled') throw new Bad('The contract is cancelled'); const date = isDate(b.date) ? b.date : todayIst(); const upto = isDate(b.upto) ? b.upto : date;
    const due = k.periods.filter((p: any) => !p.bill && p.from <= upto); if (!due.length) throw new Bad(`Nothing to bill on ${k.number} up to ${dmy(upto)}`); if (!k.item_id) throw new Bad('The contract has no service item to bill');
    const inv = await call(req, 'POST', '/api/invoices', { kind: 'sales', date, party_id: k.customer_id, narration: `${k.number} service contract`,
      lines: due.map((p: any) => ({ item_id: k.item_id, qty: 1, rate: p.amount, description: `${k.number} ${k.kind === 'comprehensive' ? 'comprehensive AMC' : 'AMC'} ${dmy(p.from)} to ${dmy(p.to)}` })) });
    for (const p of due) await db.query(`insert into service_contract_bill (contract_id, period_from, voucher_id) values ($1,$2,$3) on conflict (contract_id, period_from) do update set voucher_id = excluded.voucher_id`, [k.id, p.from, inv.id]);
    return { id: inv.id, number: inv.number, periods: due.length, total: inv.total }; }));
  app.post('/api/service/contracts/:id/renew', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = await contractOf(c, req.params.id); const b: any = req.body || {};
    if (k.status !== 'active') throw new Bad(`The contract is ${k.status}`); const from = addDays(k.to_date, 1); const to = isDate(b.to_date) ? b.to_date : addDays(addMonths(from, 12), -1);
    const r = await call(req, 'POST', '/api/service/contracts', { customer_id: k.customer_id, kind: b.kind ?? k.kind, covers: k.covers, from_date: from, to_date: to, value: b.value ?? k.value, billing: b.billing ?? k.billing, item_id: k.item_id, visits: b.visits ?? k.visits, response_hours: k.response_hours, note: str(b.note) || k.note, renewed_from: k.id });
    await db.query(`update service_contract set status = 'renewed' where id = $1`, [k.id]); await audit(db, req, 'service_contract', k.id, 'update', { status: 'active' }, { status: 'renewed', to: r.number }); return r; }));
  app.post('/api/service/contracts/:id/cancel', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const k = await contractOf(c, req.params.id); const why = str(req.body?.reason);
    if (k.status !== 'active') throw new Bad(`The contract is ${k.status}`); if (!why) throw new Bad('Give the reason');
    await db.query(`update service_contract set status = 'cancelled', note = concat_ws(E'\n', note, $2::text) where id = $1`, [k.id, 'Cancelled: ' + why]); await audit(db, req, 'service_contract', k.id, 'cancel', null, { reason: why }); return { ok: true }; }));

  // ---------- SVC-02 warranty ----------
  const warranties = async (c: string, q?: string) => (await db.query(`select w.id, w.item_id, i.name item, w.serial_no, w.customer_id, l.name customer, w.voucher_id, v.number invoice, to_char(w.sold_on,'YYYY-MM-DD') sold_on, w.months, to_char(w.ends_on,'YYYY-MM-DD') ends_on, w.source, w.status, w.note,
      (select count(*)::int from service_ticket t where t.warranty_id = w.id and t.status <> 'cancelled') claims, (select coalesce(sum(t.spares_cost),0)::float from service_ticket t where t.warranty_id = w.id and t.status <> 'cancelled') cost
    from warranty w join item i on i.id = w.item_id left join ledger l on l.id = w.customer_id left join voucher v on v.id = w.voucher_id where w.company_id = $1 ${q ? `and (w.serial_no ilike $2 or i.name ilike $2 or l.name ilike $2)` : ''} order by w.sold_on desc, w.serial_no limit 500`, q ? [c, `%${q}%`] : [c])).rows
    .map((w: any) => ({ ...w, state: w.status === 'void' ? 'void' : w.ends_on < todayIst() ? 'expired' : days(todayIst(), w.ends_on) <= 30 ? 'expiring' : 'active' }));
  app.get('/api/service/warranties', h(async (req) => warranties(companyOf(req), str(req.query?.q) || undefined)));
  // Register every serial sold on a posted sales invoice whose item carries a warranty, from the sale date.
  app.post('/api/service/warranties/pull', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req);
    const r = await db.query(`insert into warranty (company_id, item_id, serial_no, customer_id, voucher_id, sold_on, months, ends_on, source)
      select distinct on (s.item_id, s.serial_no) $1::uuid, s.item_id, s.serial_no, v.party_ledger_id, v.id, v.date, i.warranty_months, ((v.date + make_interval(months => i.warranty_months))::date - 1), 'sale'
      from serial s join item i on i.id = s.item_id and coalesce(i.warranty_months,0) > 0 join serial_move sm on sm.serial_id = s.id join stock_move m on m.id = sm.stock_move_id and m.kind = 'sale'
      join voucher v on v.id = m.voucher_id and v.status = 'posted' where s.company_id = $1 and not exists (select 1 from warranty w where w.company_id = $1 and w.item_id = s.item_id and w.serial_no = s.serial_no)
      order by s.item_id, s.serial_no, v.date desc on conflict do nothing`, [c]);
    if (r.rowCount) await audit(db, req, 'warranty', 'pull', 'insert', null, { registered: r.rowCount }); return { registered: r.rowCount ?? 0 }; }));
  app.post('/api/service/warranties', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const it = await item(c, b.item_id); if (!it) throw new Bad('Choose the item');
    const serial = str(b.serial_no)?.toUpperCase(); if (!serial) throw new Bad('Give the serial number'); const cu = b.customer_id ? await customer(c, b.customer_id) : null; if (!isDate(b.sold_on)) throw new Bad('Give the date of sale or installation'); if (b.sold_on > todayIst()) throw new Bad('The date of sale cannot be in the future');
    const months = Math.round(+(b.months ?? it.warranty_months ?? 0)); if (!(months > 0 && months <= 240)) throw new Bad('Give the warranty in months');
    const r = (await db.query(`insert into warranty (company_id, item_id, serial_no, customer_id, sold_on, months, ends_on, source, note) values ($1,$2,$3,$4,$5,$6,(($5::date + make_interval(months => $6::int))::date - 1),'manual',$7) returning id`,
      [c, it.id, serial, cu?.id ?? null, b.sold_on, months, str(b.note) || null]).catch(e => { if (e.code === '23505') throw new Bad(`${it.name} ${serial} already has a warranty`, 409); throw e; })).rows[0];
    await audit(db, req, 'warranty', r.id, 'insert', null, { item: it.name, serial }); return { id: r.id }; }));
  app.post('/api/service/warranties/:id/void', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const why = str(req.body?.reason); if (!why) throw new Bad('Give the reason');
    const r = await db.query(`update warranty set status = 'void', note = concat_ws(E'\n', note, $3::text) where id = $1 and company_id = $2 and status = 'active'`, [req.params.id, c, 'Void: ' + why]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No active warranty like that', 404); await audit(db, req, 'warranty', req.params.id, 'update', null, { status: 'void', reason: why }); return { ok: true }; }));

  /** What covers a call: warranty on the serial, else a contract of the customer covering the item or serial, else chargeable. */
  const coverFor = async (c: string, customerId: string, itemId: string | null, serial: string | null, on: string) => {
    if (itemId && serial) { const w = (await db.query(`select id, to_char(ends_on,'YYYY-MM-DD') ends_on from warranty where company_id = $1 and item_id = $2 and serial_no = $3 and status = 'active'`, [c, itemId, serial])).rows[0];
      if (w && w.ends_on >= on) return { cover: 'warranty', warranty_id: w.id, contract_id: null, detail: `Under warranty till ${dmy(w.ends_on)}` }; }
    const ks = (await db.query(`select id, number, covers, response_hours, to_char(to_date,'YYYY-MM-DD') to_date from service_contract where company_id = $1 and customer_id = $2 and status in ('active','renewed') and $3::date between from_date and to_date order by to_date desc`, [c, customerId, on])).rows;
    const k = ks.find((k: any) => !k.covers.length || k.covers.some((x: any) => x.item_id === itemId && (!x.serial_no || x.serial_no === serial)));
    if (k) return { cover: 'amc', warranty_id: null, contract_id: k.id, response_hours: k.response_hours, detail: `Covered by ${k.number} till ${dmy(k.to_date)}` };
    return { cover: 'chargeable', warranty_id: null, contract_id: null, detail: 'Not under warranty or contract: chargeable' }; };
  app.get('/api/service/cover', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; if (!q.customer_id) throw new Bad('Choose the customer');
    return coverFor(c, q.customer_id, q.item_id || null, str(q.serial_no)?.toUpperCase() || null, isDate(q.on) ? q.on : todayIst()); }));

  // ---------- SVC-03 tickets ----------
  const tickets = async (c: string, id?: string) => (await db.query(`select t.id, t.number, t.customer_id, l.name customer, t.contact, t.site, t.item_id, i.name item, t.serial_no, t.kind, t.cover, t.warranty_id, t.contract_id, k.number contract,
      t.problem, t.priority, t.engineer, to_char(t.opened_at,'YYYY-MM-DD"T"HH24:MI') opened_at, to_char(t.assigned_at,'YYYY-MM-DD"T"HH24:MI') assigned_at, to_char(t.visited_at,'YYYY-MM-DD"T"HH24:MI') visited_at,
      to_char(t.resolved_at,'YYYY-MM-DD"T"HH24:MI') resolved_at, to_char(t.due_at,'YYYY-MM-DD"T"HH24:MI') due_at, to_char(t.closed_at,'YYYY-MM-DD"T"HH24:MI') closed_at, t.status, t.finding, t.action, t.spares, t.spares_cost::float spares_cost,
      t.charge::float charge, t.voucher_id, v.number invoice, t.signed_by, t.rating, t.feedback, t.cancel_reason
    from service_ticket t join ledger l on l.id = t.customer_id left join item i on i.id = t.item_id left join service_contract k on k.id = t.contract_id left join voucher v on v.id = t.voucher_id
    where t.company_id = $1 ${id ? 'and t.id = $2' : ''} order by (t.status in ('closed','cancelled')), t.opened_at desc limit 500`, id ? [c, id] : [c])).rows
    .map((t: any) => { const end = t.resolved_at ?? nowIst(); return { ...t, late: !!t.due_at && end > t.due_at && t.status !== 'cancelled', hours: r1(hoursBetween(t.opened_at, end)) }; });
  const ticketOf = async (c: string, id: string) => { const t = (await tickets(c, id).catch(() => []))[0]; if (!t) throw new Bad('No ticket like that', 404); return t; };
  app.get('/api/service/tickets', h(async (req) => tickets(companyOf(req))));
  app.get('/api/service/tickets/:id', h(async (req) => ticketOf(companyOf(req), req.params.id)));
  app.post('/api/service/tickets', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const cu = await customer(c, b.customer_id); const it = await item(c, b.item_id);
    const problem = str(b.problem); if (!problem) throw new Bad(b.kind === 'visit' ? 'Say what the visit is for' : 'Describe the problem');
    const kind = ['breakdown', 'installation', 'visit', 'warranty'].includes(b.kind) ? b.kind : 'breakdown'; const serial = str(b.serial_no)?.toUpperCase() || null; const opened = isStamp(b.opened_at) ? stamp(b.opened_at) : nowIst(); if (opened > nowIst()) throw new Bad('The call cannot be logged in the future');
    let cv: any = await coverFor(c, cu.id, it?.id ?? null, serial, opened.slice(0, 10));
    if (b.contract_id) { const k = await contractOf(c, b.contract_id); if (k.customer_id !== cu.id) throw new Bad(`${k.number} is not ${cu.name}'s contract`); if (k.status === 'cancelled' || opened.slice(0, 10) < k.from_date || opened.slice(0, 10) > k.to_date) throw new Bad(`${k.number} is not in force on the date`);
      cv = { cover: 'amc', warranty_id: null, contract_id: k.id, response_hours: k.response_hours }; }
    if (kind === 'visit' && cv.cover !== 'amc') throw new Bad('A preventive visit needs a contract in force');
    if (kind === 'warranty' && cv.cover !== 'warranty') throw new Bad('This serial is not under warranty on the date');
    const priority = ['low', 'normal', 'high', 'critical'].includes(b.priority) ? b.priority : 'normal'; const due = addHours(opened, cv.response_hours ?? SLA_HOURS[priority]);
    const engineer = str(b.engineer) || null;
    const r = await next(c, 'service_ticket', 'ST/', async n => (await db.query(`insert into service_ticket (company_id, number, customer_id, contact, site, item_id, serial_no, kind, cover, warranty_id, contract_id, problem, priority, engineer, opened_at, assigned_at, due_at, status, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning id`, [c, n, cu.id, str(b.contact) || null, str(b.site) || null, it?.id ?? null, serial, kind, cv.cover, cv.warranty_id, cv.contract_id, problem, priority, engineer, opened, engineer ? opened : null, due, engineer ? 'assigned' : 'open', req.user?.id])).rows[0].id);
    await audit(db, req, 'service_ticket', r.id, 'insert', null, { number: r.number, cover: cv.cover }); return { ...r, cover: cv.cover, due_at: due }; }));
  app.post('/api/service/tickets/:id/assign', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await ticketOf(c, req.params.id); const eng = str(req.body?.engineer);
    if (!['open', 'assigned'].includes(t.status)) throw new Bad(`The ticket is ${t.status}`); if (!eng) throw new Bad('Choose the engineer');
    const at = isStamp(req.body?.visit_at) ? stamp(req.body.visit_at) : null;
    await db.query(`update service_ticket set engineer = $2, assigned_at = coalesce(assigned_at, $3), visited_at = coalesce($4, visited_at), status = 'assigned' where id = $1`, [t.id, eng, nowIst(), at]); await audit(db, req, 'service_ticket', t.id, 'update', null, { engineer: eng }); return { ok: true }; }));
  // Spares: under warranty or contract they are issued from stock at cost (stock journal); on a chargeable call they go on the customer's bill.
  app.post('/api/service/tickets/:id/spares', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await ticketOf(c, req.params.id);
    if (!['open', 'assigned', 'resolved'].includes(t.status)) throw new Bad(`The ticket is ${t.status}`);
    const lines = (Array.isArray(req.body?.lines) ? req.body.lines : []).filter((l: any) => l?.item_id && +l.qty > 0); if (!lines.length) throw new Bad('Choose the spares and quantities');
    if (t.cover === 'chargeable') { const add: any[] = [];
      for (const l of lines) { const it = await item(c, l.item_id); if (it!.is_service) throw new Bad(`${it!.name} is a service, not a spare`); const rate = +l.rate > 0 ? +l.rate : it!.sale_rate; if (!(rate > 0)) throw new Bad(`Give the rate for ${it!.name}`);
        add.push({ item_id: it!.id, item: it!.name, qty: +l.qty, rate: r2(rate), godown_id: l.godown_id || undefined, to_bill: true }); }
      await db.query(`update service_ticket set spares = spares || $2::jsonb where id = $1`, [t.id, JSON.stringify(add)]); await audit(db, req, 'service_ticket', t.id, 'update', null, { spares_to_bill: add.length }); return { to_bill: add.length }; }
    const date = isDate(req.body?.date) ? req.body.date : todayIst();
    const sj = await call(req, 'POST', '/api/stock/journals', { date, narration: `Spares for ${t.number} (${t.cover === 'warranty' ? 'warranty' : t.contract}) ${t.customer}`, consume: lines.map((l: any) => ({ item_id: l.item_id, qty: l.qty, godown_id: l.godown_id || undefined })) });
    const add = sj.lines.filter((l: any) => l.side === 'consume').map((l: any) => ({ item_id: l.item_id, item: l.item, qty: l.qty, uqc: l.uqc, value: l.value, journal: sj.number }));
    await db.query(`update service_ticket set spares = spares || $2::jsonb, stock_doc_ids = array_append(stock_doc_ids, $3::uuid), spares_cost = spares_cost + $4 where id = $1`, [t.id, JSON.stringify(add), sj.id, sj.consumed]);
    await audit(db, req, 'service_ticket', t.id, 'update', null, { spares: sj.consumed, journal: sj.number }); return { journal: sj.number, value: sj.consumed }; }));
  app.post('/api/service/tickets/:id/resolve', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await ticketOf(c, req.params.id); const b: any = req.body || {};
    if (!['open', 'assigned'].includes(t.status)) throw new Bad(`The ticket is ${t.status}`); if (!t.engineer && !str(b.engineer)) throw new Bad('Assign an engineer first');
    const action = str(b.action); if (!action) throw new Bad('Say what was done'); if (t.kind === 'breakdown' && !str(b.finding)) throw new Bad('Give the fault found');
    const at = isStamp(b.resolved_at) ? stamp(b.resolved_at) : nowIst(); if (at < t.opened_at) throw new Bad('It cannot be resolved before it was logged');
    const visit = isStamp(b.visited_at) ? stamp(b.visited_at) : t.visited_at ?? at; if (visit < t.opened_at || visit > at) throw new Bad('The visit must be between logging and resolving');
    await db.query(`update service_ticket set status = 'resolved', engineer = coalesce(engineer, $2), finding = $3, action = $4, resolved_at = $5, visited_at = $6, assigned_at = coalesce(assigned_at, $6) where id = $1`, [t.id, str(b.engineer) || null, str(b.finding) || null, action, at, visit]);
    await audit(db, req, 'service_ticket', t.id, 'update', { status: t.status }, { status: 'resolved' }); return { ok: true }; }));
  // Close with the customer's sign-off; a chargeable call is billed (service charge and spares) in the same step.
  app.post('/api/service/tickets/:id/close', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await ticketOf(c, req.params.id); const b: any = req.body || {};
    if (t.status !== 'resolved') throw new Bad(t.status === 'closed' ? 'Already closed' : 'Resolve the ticket first'); const signed = str(b.signed_by); if (!signed) throw new Bad('Give the name of the customer who signed off');
    const rating = b.rating == null || b.rating === '' ? null : Math.round(+b.rating); if (rating != null && !(rating >= 1 && rating <= 5)) throw new Bad('Rating is 1 to 5');
    let inv: any = null; const charge = t.cover === 'chargeable' ? r2(+b.charge || 0) : 0;
    if (charge < 0) throw new Bad('The charge cannot be negative');
    const toBill = t.spares.filter((s: any) => s.to_bill);
    if (charge > 0 || toBill.length) { const svc = charge > 0 ? await item(c, b.item_id, true) : null; if (charge > 0 && !svc) throw new Bad('Choose the service item for the visit charge');
      inv = await call(req, 'POST', '/api/invoices', { kind: 'sales', date: isDate(b.date) ? b.date : todayIst(), party_id: t.customer_id, narration: `Service ${t.number}${t.serial_no ? ` ${t.item} ${t.serial_no}` : ''}`,
        lines: [...toBill.map((s: any) => ({ item_id: s.item_id, qty: s.qty, rate: s.rate, godown_id: s.godown_id })), ...(svc ? [{ item_id: svc.id, qty: 1, rate: charge, description: `Service charge ${t.number}` }] : [])] }); }
    await db.query(`update service_ticket set status = 'closed', signed_by = $2, rating = $3, feedback = $4, charge = $5, voucher_id = $6, closed_at = $7 where id = $1`, [t.id, signed, rating, str(b.feedback) || null, charge, inv?.id ?? null, nowIst()]);
    await audit(db, req, 'service_ticket', t.id, 'update', { status: 'resolved' }, { status: 'closed', invoice: inv?.number ?? null }); return { ok: true, invoice: inv?.number ?? null, total: inv?.total ?? 0 }; }));
  app.post('/api/service/tickets/:id/cancel', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const t = await ticketOf(c, req.params.id); const why = str(req.body?.reason);
    if (['closed', 'cancelled'].includes(t.status)) throw new Bad(`The ticket is ${t.status}`); if (!why) throw new Bad('Give the reason'); if (t.stock_doc_ids?.length || t.spares.some((s: any) => !s.to_bill)) throw new Bad('Spares were issued on this ticket: cancel the stock journal first or close the ticket');
    await db.query(`update service_ticket set status = 'cancelled', cancel_reason = $2 where id = $1`, [t.id, why]); await audit(db, req, 'service_ticket', t.id, 'cancel', null, { reason: why }); return { ok: true }; }));
  // Engineers and products: calls closed, time to resolve, within response time, rating; repeat calls on the same serial; warranty cost by product.
  app.get('/api/service/analysis', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -89);
    const ts = (await tickets(c)).filter((t: any) => t.status !== 'cancelled' && t.opened_at.slice(0, 10) >= from && t.opened_at.slice(0, 10) <= to);
    const eng = new Map<string, any>(); for (const t of ts.filter((t: any) => t.engineer)) { const e = eng.get(t.engineer) ?? { engineer: t.engineer, calls: 0, resolved: 0, hours: 0, in_time: 0, ratings: [] as number[] }; e.calls++;
      if (t.resolved_at) { e.resolved++; e.hours += hoursBetween(t.opened_at, t.resolved_at); if (!t.late) e.in_time++; } if (t.rating) e.ratings.push(t.rating); eng.set(t.engineer, e); }
    const prod = new Map<string, any>(); for (const t of ts.filter((t: any) => t.item_id)) { const p = prod.get(t.item_id) ?? { item_id: t.item_id, item: t.item, calls: 0, warranty_calls: 0, warranty_cost: 0, amc_cost: 0 }; p.calls++;
      if (t.cover === 'warranty') { p.warranty_calls++; p.warranty_cost += t.spares_cost; } if (t.cover === 'amc') p.amc_cost += t.spares_cost; prod.set(t.item_id, p); }
    const bySerial = new Map<string, any[]>(); for (const t of ts.filter((t: any) => t.serial_no && t.kind !== 'visit')) { const k = `${t.item_id}|${t.serial_no}`; bySerial.set(k, [...(bySerial.get(k) ?? []), t]); }
    return { from, to, calls: ts.length, open: ts.filter((t: any) => !['closed', 'resolved'].includes(t.status)).length, late: ts.filter((t: any) => t.late).length,
      engineers: [...eng.values()].map(e => ({ engineer: e.engineer, calls: e.calls, resolved: e.resolved, avg_hours: e.resolved ? r1(e.hours / e.resolved) : null, in_time_pct: e.resolved ? Math.round(e.in_time / e.resolved * 100) : null, rating: e.ratings.length ? r1(e.ratings.reduce((a: number, x: number) => a + x, 0) / e.ratings.length) : null })).sort((a, b) => b.calls - a.calls),
      products: [...prod.values()].map(p => ({ ...p, warranty_cost: r2(p.warranty_cost), amc_cost: r2(p.amc_cost) })).sort((a, b) => b.calls - a.calls),
      repeats: [...bySerial.values()].filter(x => x.length > 1).map(x => ({ item: x[0].item, serial_no: x[0].serial_no, customer: x[0].customer, calls: x.length, tickets: x.map((t: any) => t.number) })) }; }));

  // ---------- SVC-04 complaints and CAPA ----------
  const complaints = async (c: string, id?: string) => (await db.query(`select p.id, p.number, p.customer_id, l.name customer, to_char(p.received_on,'YYYY-MM-DD') received_on, p.item_id, i.name item, p.batch_or_serial, p.ticket_id, t.number ticket,
      p.category, p.severity, p.description, p.containment, p.root_cause, p.why, p.corrective, p.preventive, p.owner, to_char(p.target_on,'YYYY-MM-DD') target_on, p.status, p.effective, p.closure_note, to_char(p.closed_on,'YYYY-MM-DD') closed_on
    from complaint p join ledger l on l.id = p.customer_id left join item i on i.id = p.item_id left join service_ticket t on t.id = p.ticket_id where p.company_id = $1 ${id ? 'and p.id = $2' : ''} order by (p.status = 'closed'), p.received_on desc, p.number desc limit 500`, id ? [c, id] : [c])).rows
    .map((p: any) => ({ ...p, overdue: p.status !== 'closed' && !!p.target_on && p.target_on < todayIst(), age: days(p.received_on, p.closed_on ?? todayIst()) }));
  const complaintOf = async (c: string, id: string) => { const p = (await complaints(c, id).catch(() => []))[0]; if (!p) throw new Bad('No complaint like that', 404); return p; };
  app.get('/api/service/complaints', h(async (req) => complaints(companyOf(req))));
  app.post('/api/service/complaints', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const b: any = req.body || {}; const cu = await customer(c, b.customer_id); const it = await item(c, b.item_id);
    const desc = str(b.description); if (!desc) throw new Bad('Describe the complaint'); const on = isDate(b.received_on) ? b.received_on : todayIst(); if (on > todayIst()) throw new Bad('The complaint cannot be received in the future'); if (isDate(b.target_on) && b.target_on < on) throw new Bad('The target date cannot be before the complaint was received');
    if (b.ticket_id) await ticketOf(c, b.ticket_id);
    const r = await next(c, 'complaint', 'CC/', async n => (await db.query(`insert into complaint (company_id, number, customer_id, received_on, item_id, batch_or_serial, ticket_id, category, severity, description, containment, owner, target_on)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`, [c, n, cu.id, on, it?.id ?? null, str(b.batch_or_serial) || null, b.ticket_id || null, ['quality', 'delivery', 'billing', 'service', 'other'].includes(b.category) ? b.category : 'quality',
        ['minor', 'major', 'critical'].includes(b.severity) ? b.severity : 'minor', desc, str(b.containment) || null, str(b.owner) || null, isDate(b.target_on) ? b.target_on : addDays(on, b.severity === 'critical' ? 7 : 30)])).rows[0].id);
    await audit(db, req, 'complaint', r.id, 'insert', null, { number: r.number }); return r; }));
  // Investigation: containment, five whys, root cause, corrective and preventive action, owner and target; status moves on as it fills.
  app.put('/api/service/complaints/:id', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const p = await complaintOf(c, req.params.id); const b: any = req.body || {};
    if (p.status === 'closed') throw new Bad('The complaint is closed'); const why = (Array.isArray(b.why) ? b.why : p.why).map((x: any) => str(x)).filter(Boolean).slice(0, 5);
    const v = (k: string) => k in b ? str(b[k]) || null : p[k]; const target = 'target_on' in b ? (isDate(b.target_on) ? b.target_on : null) : p.target_on; if (target && target < p.received_on) throw new Bad('The target date cannot be before the complaint was received');
    const status = v('corrective') || v('preventive') ? 'action' : v('root_cause') || why.length || v('containment') ? 'investigating' : 'open';
    await db.query(`update complaint set containment = $2, root_cause = $3, why = $4, corrective = $5, preventive = $6, owner = $7, target_on = $8, status = $9, severity = $10 where id = $1`,
      [p.id, v('containment'), v('root_cause'), JSON.stringify(why), v('corrective'), v('preventive'), v('owner'), target, status, ['minor', 'major', 'critical'].includes(b.severity) ? b.severity : p.severity]);
    await audit(db, req, 'complaint', p.id, 'update', { status: p.status }, { status }); return { status }; }));
  app.post('/api/service/complaints/:id/close', h(async (req) => { mustEdit(req, 'sales'); const c = companyOf(req); const p = await complaintOf(c, req.params.id); const b: any = req.body || {};
    if (p.status === 'closed') throw new Bad('Already closed'); if (!p.root_cause || !p.corrective || !p.preventive) throw new Bad('Record the root cause, corrective action and preventive action before closing');
    if (typeof b.effective !== 'boolean') throw new Bad('Say whether the action was checked and found effective'); if (!b.effective && !str(b.closure_note)) throw new Bad('Say why it is closed though the action was not effective');
    await db.query(`update complaint set status = 'closed', effective = $2, closure_note = $3, closed_on = $4 where id = $1`, [p.id, b.effective, str(b.closure_note) || null, todayIst()]);
    await audit(db, req, 'complaint', p.id, 'update', { status: p.status }, { status: 'closed', effective: b.effective }); return { ok: true }; }));

  app.get('/api/service/summary', h(async (req) => { const c = companyOf(req); const ts = await tickets(c); const ks = await contracts(c); const ws = await warranties(c); const ps = await complaints(c);
    return { tickets_open: ts.filter((t: any) => ['open', 'assigned'].includes(t.status)).length, tickets_late: ts.filter((t: any) => t.late && ['open', 'assigned'].includes(t.status)).length,
      contracts_expiring: ks.filter((k: any) => k.state === 'expiring').length, contracts_to_bill: ks.filter((k: any) => k.to_bill > 0).length, visits_behind: ks.filter((k: any) => k.visits_behind).length,
      warranties_expiring: ws.filter((w: any) => w.state === 'expiring').length, complaints_open: ps.filter((p: any) => p.status !== 'closed').length, complaints_overdue: ps.filter((p: any) => p.overdue).length }; }));
}
