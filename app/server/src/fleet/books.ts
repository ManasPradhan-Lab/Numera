// Fleet management talks to the rest of Numera only through this file (Manas, 8 Dec 2026: every module must work alone, in bundles
// or as the full ERP). A fleet-only edition replaces these functions: ledgers and vouchers become an export for the customer's own
// books, employees/assets/loans/dispatches/van days simply return nothing. Everything else in server/src/fleet/ uses fleet_* tables.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, audit } from '../routes/common.ts';
import { sysLedger } from '../routes/gst.ts';

export const EXPENSE: Record<string, [string, string]> = {   // head -> [system code, ledger name] under Indirect Expenses
  fuel: ['flt_fuel', 'Vehicle Fuel'], service: ['flt_repair', 'Vehicle Repairs and Maintenance'], tyres: ['flt_tyres', 'Vehicle Tyres'],
  renewals: ['flt_ins_tax', 'Vehicle Insurance, Tax and Permits'], fines: ['flt_fines', 'Traffic Fines and Penalties'], trip: ['flt_trip', 'Tolls, Parking and Trip Expenses'],
};
export const INCOME: [string, string] = ['flt_freight', 'Freight Earned (Own Vehicles)'];

export function books(app: FastifyInstance, db: pg.Pool) {
  /** Calls a Numera API as the signed-in user, so its own rules, approvals and audit apply. */
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j;
  };
  const groupOf = async (c: string, ledger: string) => (await db.query(`with recursive up(id, parent_id, code) as (select g.id, g.parent_id, g.code from ledger l join account_group g on g.id = l.group_id where l.id = $2 and l.company_id = $1
      union all select g.id, g.parent_id, g.code from account_group g join up on g.id = up.parent_id) select array_agg(code) codes from up`, [c, ledger])).rows[0]?.codes as string[] | null;
  return {
    call,
    /** Is another module switched on for this company? Uses the admin console's switch when it is installed; on otherwise. */
    async moduleOn(c: string, key: string): Promise<boolean> {
      try { const p = '../lib/console.ts'; const m: any = await import(p); if (typeof m.moduleOn === 'function') return !!(await m.moduleOn(db, c, key)); } catch { /* console not installed */ }
      return true;
    },
    /** The expense ledger for a fleet cost head (made once, under Indirect Expenses). */
    expenseLedger: (c: string, head: string) => { const e = EXPENSE[head]; if (!e) throw new Bad('No such cost head'); return sysLedger(db, c, e[0], e[1], 'ie'); },
    incomeLedger: (c: string) => sysLedger(db, c, INCOME[0], INCOME[1], 'ii'),
    /** The driver's advance account under Loans and Advances (asset). */
    driverLedger: (c: string, d: { id: string; name: string }) => sysLedger(db, c, 'flt_drv_' + d.id.slice(0, 8), `Driver Advance - ${d.name}`, 'la'),
    /** Cash, bank or party ledger of this company? Returns its kind for the voucher type. */
    async ledgerKind(c: string, id: string): Promise<'cash' | 'bank' | 'party' | 'other'> {
      const codes = await groupOf(c, id); if (!codes) throw new Bad('Choose a ledger of this company');
      return codes.includes('cash') ? 'cash' : codes.some(x => ['bank', 'bod'].includes(x)) ? 'bank' : codes.some(x => ['sc', 'sd'].includes(x)) ? 'party' : 'other';
    },
    /** A cost centre for the vehicle (category "Vehicles"), made the first time it is needed. */
    async vehicleCostCentre(req: FastifyRequest, c: string, name: string): Promise<string> {
      const have = (await db.query(`select id from cost_centre where company_id = $1 and lower(name) = lower($2)`, [c, name])).rows[0]?.id; if (have) return have;
      const cat = (await db.query(`insert into cost_category (company_id, name) values ($1,'Vehicles') on conflict (company_id, name) do update set name = excluded.name returning id`, [c])).rows[0].id;
      const r = (await db.query(`insert into cost_centre (company_id, category_id, name) values ($1,$2,$3) returning id`, [c, cat, name])).rows[0];
      await db.query(`update company set cost_centres_on = true where id = $1 and not cost_centres_on`, [c]);
      await audit(db, req, 'cost_centre', r.id, 'insert', null, { name, category: 'Vehicles', by: 'fleet' }); return r.id;
    },
    /** One voucher: debit lines (each may carry a cost centre), one credit ledger. Cash or bank -> payment; anything else -> journal.
     *  A receipt when money comes in (credit lines given instead of debit). Returns id, number and whether it waits for approval. */
    async post(req: FastifyRequest, c: string, p: { date: string; narration: string; credit_ledger_id: string; lines: { ledger_id: string; amount: number; cost_centre_id?: string | null; narration?: string }[]; receipt?: boolean }) {
      const r2 = (n: number) => Math.round(n * 100) / 100;
      const kind = await this.ledgerKind(c, p.credit_ledger_id); const total = r2(p.lines.reduce((s, l) => s + l.amount, 0)); if (!(total > 0)) throw new Bad('Nothing to post');
      const lines: any[] = p.lines.filter(l => l.amount > 0).map(l => ({ ledger_id: l.ledger_id, [p.receipt ? 'cr' : 'dr']: r2(l.amount), narration: l.narration, cost: l.cost_centre_id ? [{ cost_centre_id: l.cost_centre_id, amount: r2(l.amount) }] : [] }));
      const money = kind === 'cash' || kind === 'bank';
      lines.push({ ledger_id: p.credit_ledger_id, [p.receipt ? 'dr' : 'cr']: total, ...(kind === 'bank' ? { bank: { mode: 'neft', instrument_date: p.date } } : {}),
        ...(kind === 'party' && !p.receipt ? { bills: [{ ref_type: 'new', bill_name: p.narration.slice(0, 40), amount: total }] } : {}) });
      const type = money ? (p.receipt ? 'receipt' : 'payment') : 'journal';
      const v = await call(req, 'POST', '/api/vouchers', { type, date: p.date, narration: p.narration, lines });
      return { id: v.id as string, number: v.number as string, approval: v.approval as string | undefined };
    },
    /** Parts issued from stock to a vehicle job: a consumption stock journal. Returns its id and the value consumed. */
    async issueParts(req: FastifyRequest, p: { date: string; narration: string; lines: { item_id: string; qty: number; godown_id?: string }[] }) {
      const sj = await call(req, 'POST', '/api/stock/journals', { date: p.date, narration: p.narration, consume: p.lines });
      return { id: sj.id as string, value: Number(sj.consumed ?? 0) };
    },
    /** Pick lists for the vehicle and driver forms (each empty when that part of Numera is not there). */
    async lists(c: string) {
      const q = async (sql: string) => (await db.query(sql, [c]).catch(() => ({ rows: [] as any[] }))).rows;
      const [employees, assets, loans, godowns, branches, money, suppliers, customers] = await Promise.all([
        q(`select id, code, name from employee where company_id = $1 and dol is null order by name`),
        q(`select a.id, a.code, a.name from asset a where a.company_id = $1 order by a.code`),
        q(`select id, lender || coalesce(' ' || account_no, '') name, kind from borrowing where company_id = $1 order by lender`),
        q(`select id, name from godown where company_id = $1 order by name`),
        q(`select id, name from branch where company_id = $1 order by name`),
        q(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and g.code in ('cash','bank','bod') order by l.name`),
        q(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and g.code = 'sc' order by l.name`),
        q(`select l.id, l.name from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and l.is_active and g.code = 'sd' order by l.name`)]);
      return { employees, assets, loans, godowns, branches, money, suppliers, customers };
    },
    /** Logistics trips (LOG-02) on this vehicle number not yet on a fleet trip sheet. */
    async dispatchesFor(c: string, reg: string) {
      if (!(await this.moduleOn(c, 'logistics'))) return [];
      return (await db.query(`select d.id, d.number, to_char(d.date,'YYYY-MM-DD') date, d.route, d.driver, d.status, d.freight_expected::float freight
        from dispatch d where d.company_id = $1 and d.status in ('dispatched','delivered') and upper(regexp_replace(coalesce(d.vehicle_no,''), '[\\s\\-.]', '', 'g')) = $2
          and not exists (select 1 from fleet_trip t where t.dispatch_id = d.id and t.status <> 'cancelled') order by d.date desc limit 50`, [c, reg]).catch(() => ({ rows: [] }))).rows;
    },
    /** Van sales days (SAL-31) of the salesman whose van is this vehicle's godown, not yet on a trip sheet. */
    async vanDaysFor(c: string, godown: string | null) {
      if (!godown || !(await this.moduleOn(c, 'vansales'))) return [];
      return (await db.query(`select vd.id, vd.number, to_char(vd.day,'YYYY-MM-DD') date, s.name salesman, vd.status from van_day vd join salesman s on s.id = vd.salesman_id
        where vd.company_id = $1 and s.van_godown_id = $2 and not exists (select 1 from fleet_trip t where t.van_day_id = vd.id and t.status <> 'cancelled') order by vd.day desc limit 30`, [c, godown]).catch(() => ({ rows: [] }))).rows;
    },
    /** Depreciation booked on each fixed asset between two dates (from the depreciation runs). */
    async depreciation(c: string, from: string, to: string): Promise<Map<string, number>> {
      const rows = (await db.query(`select l->>'asset_id' asset_id, sum((l->>'amount')::numeric)::float amount from depreciation_run r, jsonb_array_elements(r.lines) l
        where r.company_id = $1 and r.status = 'posted' and r.date_to between $2 and $3 group by 1`, [c, from, to]).catch(() => ({ rows: [] }))).rows;
      return new Map(rows.map((r: any) => [r.asset_id, r.amount]));
    },
    /** Is this login linked to an employee? Used to find the driver on the phone. */
    async employeeOfUser(c: string, user: string) { return (await db.query(`select id from employee where company_id = $1 and user_id = $2`, [c, user]).catch(() => ({ rows: [] }))).rows[0]?.id as string | undefined; },
  };
}
export type Books = ReturnType<typeof books>;
