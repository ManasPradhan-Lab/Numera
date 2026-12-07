// CPX-01 Capex projects: budget by head; every entry booked to the project's capital work-in-progress ledger counts as spend
// (purchase bills, payments, journals), tagged to a head; capitalisation moves cost from CWIP to fixed assets that start depreciating.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';

const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Budget against spend by head; spend not tagged to a head shows as "Not tagged". */
export function headView(heads: { head: string; budget: number }[], lines: { id: string; amount: number }[], tags: Record<string, string>) {
  const spent = new Map<string, number>(); for (const l of lines) { const h = tags[l.id] && heads.some(x => x.head === tags[l.id]) ? tags[l.id] : 'Not tagged'; spent.set(h, r2((spent.get(h) ?? 0) + l.amount)); }
  const out = heads.map(x => ({ head: x.head, budget: x.budget, spent: spent.get(x.head) ?? 0, left: r2(x.budget - (spent.get(x.head) ?? 0)) }));
  if (spent.get('Not tagged')) out.push({ head: 'Not tagged', budget: 0, spent: spent.get('Not tagged')!, left: -spent.get('Not tagged')! });
  return out;
}

export function registerCapex(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: FastifyRequest, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const j = x.body ? JSON.parse(x.body) : null; if (x.statusCode !== 200) throw new Bad(j?.error || `Failed (${x.statusCode})`, x.statusCode); return j; };
  // CWIP group under Fixed Assets, shown as its own Schedule III head.
  const cwipGroup = async (c: string) => (await db.query(`select id from account_group where company_id = $1 and code = 'cwip'`, [c])).rows[0]?.id
    ?? (await db.query(`insert into account_group (company_id, code, name, parent_id, nature, affects_gross, schedule3, is_fixed, sort)
        select $1, 'cwip', case when exists (select 1 from account_group where company_id = $1 and lower(name) = 'capital work-in-progress') then 'Capital Work-in-Progress (Projects)' else 'Capital Work-in-Progress' end, id, 'A', false, 'nca.cwip', true, 61
        from account_group where company_id = $1 and code = 'fa' returning id`, [c])).rows[0].id;
  const classLedger = async (c: string, classId: string) => { const k = (await db.query(`select id, code, name, ledger_id from asset_class where id = $1 and company_id = $2`, [classId, c]).catch(() => ({ rows: [] }))).rows[0]; if (!k) throw new Bad('Choose the asset class');
    if (k.ledger_id) return k.ledger_id; const code = 'fa_' + k.code.toLowerCase();
    const id = (await db.query(`select id from ledger where company_id = $1 and system_code = $2`, [c, code])).rows[0]?.id
      ?? (await db.query(`insert into ledger (company_id, group_id, system_code, name) select $1, id, $2, $3 from account_group where company_id = $1 and code = 'fa' returning id`, [c, code, k.name])).rows[0].id;
    await db.query(`update asset_class set ledger_id = $2 where id = $1`, [k.id, id]); return id; };

  const lines = async (ledger: string) => (await db.query(`select e.id, to_char(v.date,'YYYY-MM-DD') date, v.number, t.code vtype, coalesce(p.name, '') party, coalesce(e.narration, v.narration, '') narration, (e.dr - e.cr)::float amount, v.id voucher_id,
      exists (select 1 from capex_capitalisation k where k.voucher_id = v.id) capitalisation
    from voucher_line e join voucher v on v.id = e.voucher_id join voucher_type t on t.id = v.voucher_type_id left join ledger p on p.id = v.party_ledger_id where e.ledger_id = $1 and v.status = 'posted' order by v.date, v.number`, [ledger])).rows;
  const projects = async (c: string, id?: string) => { const ps = (await db.query(`select p.id, p.number, p.name, p.purpose, p.budget::float budget, p.heads, p.tags, p.ledger_id, l.name ledger, to_char(p.start_on,'YYYY-MM-DD') start_on, to_char(p.target_on,'YYYY-MM-DD') target_on,
        p.approval_ref, p.status, p.close_note from capex_project p join ledger l on l.id = p.ledger_id where p.company_id = $1 ${id ? 'and p.id = $2' : ''} order by p.start_on desc, p.number desc`, id ? [c, id] : [c])).rows;
    const out = []; for (const p of ps) { const ls = await lines(p.ledger_id); const spend = ls.filter((l: any) => !l.capitalisation);
      const spent = r2(spend.reduce((a: number, l: any) => a + l.amount, 0)), capitalised = r2(-ls.filter((l: any) => l.capitalisation).reduce((a: number, l: any) => a + l.amount, 0));
      const caps = (await db.query(`select k.id, to_char(k.date,'YYYY-MM-DD') date, k.amount::float amount, k.assets, v.number voucher from capex_capitalisation k join voucher v on v.id = k.voucher_id where k.project_id = $1 order by k.date`, [p.id])).rows;
      out.push({ ...p, spent, capitalised, cwip: r2(spent - capitalised), left: r2(p.budget - spent), used_pct: Math.round(spent / p.budget * 1000) / 10, over: spent > p.budget,
        late: p.status === 'open' && !!p.target_on && p.target_on < todayIst(), lines: id ? spend : undefined, by_head: headView(p.heads, spend, p.tags), capitalisations: caps }); }
    return out; };
  const one = async (c: string, id: string) => { const p = (await projects(c, id).catch(() => []))[0]; if (!p) throw new Bad('No project like that', 404); return p; };
  const clean = (b: any) => { const name = str(b.name, 120); if (!name) throw new Bad('Give the project a name'); const budget = r2(+b.budget); if (!(budget > 0)) throw new Bad('Give the approved budget');
    if (!isDate(b.start_on)) throw new Bad('Give the start date'); if (b.target_on && (!isDate(b.target_on) || b.target_on < b.start_on)) throw new Bad('Target date must be on or after the start');
    const heads = (Array.isArray(b.heads) ? b.heads : []).map((x: any) => ({ head: str(x?.head, 60), budget: r2(+x?.budget || 0) })).filter((x: any) => x.head);
    if (new Set(heads.map((x: any) => x.head.toLowerCase())).size !== heads.length) throw new Bad('Each head once'); if (heads.some((x: any) => !(x.budget >= 0))) throw new Bad('Head budgets cannot be below nil');
    const sum = r2(heads.reduce((a: number, x: any) => a + x.budget, 0)); if (heads.length && Math.abs(sum - budget) > 0.005) throw new Bad(`Heads add to ₹${sum}, the budget is ₹${budget}`);
    return { name, budget, heads, purpose: str(b.purpose, 500) || null, start: b.start_on, target: b.target_on || null, approval: str(b.approval_ref, 120) || null }; };

  app.get('/api/capex/projects', h(async (req) => projects(companyOf(req))));
  app.get('/api/capex/projects/:id', h(async (req) => one(companyOf(req), req.params.id)));
  app.post('/api/capex/projects', h(async (req) => { mustEdit(req); const c = companyOf(req); const v = clean(req.body || {}); const g = await cwipGroup(c);
    for (let k = 0; k < 5; k++) { const n = +(await db.query(`select coalesce(max((regexp_match(number, '(\\d+)$'))[1]::int), 0) n from capex_project where company_id = $1`, [c])).rows[0].n + 1 + k; const number = `CPX/${String(n).padStart(4, '0')}`;
      if ((await db.query(`select 1 from capex_project where company_id = $1 and number = $2`, [c, number])).rowCount) continue;
      const lname = `CWIP: ${v.name}`; if ((await db.query(`select 1 from ledger where company_id = $1 and lower(name) = lower($2)`, [c, lname])).rowCount) throw new Bad(`A ledger named "${lname}" already exists: choose another project name`, 409);
      const ledger = (await db.query(`insert into ledger (company_id, group_id, system_code, name) values ($1,$2,$3,$4) returning id`, [c, g, 'cwip_' + String(n).padStart(4, '0'), lname])).rows[0].id;
      const r = (await db.query(`insert into capex_project (company_id, number, name, purpose, budget, heads, ledger_id, start_on, target_on, approval_ref, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        [c, number, v.name, v.purpose, v.budget, JSON.stringify(v.heads), ledger, v.start, v.target, v.approval, req.user?.id ?? null])).rows[0];
      await audit(db, req, 'capex_project', r.id, 'insert', null, { number, budget: v.budget }); return { id: r.id, number, ledger_id: ledger, ledger: lname }; }
    throw new Bad('Could not number the project', 409); }));
  app.put('/api/capex/projects/:id', h(async (req) => { mustEdit(req); const c = companyOf(req); const p = await one(c, req.params.id); if (p.status !== 'open') throw new Bad(`The project is ${p.status}`);
    const v = clean({ ...p, ...(req.body || {}) });
    if (v.name !== p.name) { const lname = `CWIP: ${v.name}`;   // the project's ledger keeps its name in step
      if ((await db.query(`select 1 from ledger where company_id = $1 and lower(name) = lower($2) and id <> $3`, [c, lname, p.ledger_id])).rowCount) throw new Bad(`A ledger named "${lname}" already exists: choose another project name`, 409);
      await db.query(`update ledger set name = $2 where id = $1`, [p.ledger_id, lname]); }
    await db.query(`update capex_project set name=$2, purpose=$3, budget=$4, heads=$5, start_on=$6, target_on=$7, approval_ref=$8 where id = $1`, [p.id, v.name, v.purpose, v.budget, JSON.stringify(v.heads), v.start, v.target, v.approval]);
    await audit(db, req, 'capex_project', p.id, 'update', { budget: p.budget }, { budget: v.budget }); return { ok: true }; }));
  app.put('/api/capex/projects/:id/tag', h(async (req) => { mustEdit(req); const c = companyOf(req); const p = await one(c, req.params.id); const b: any = req.body || {};
    if (!p.lines.some((l: any) => l.id === b.line_id)) throw new Bad('That entry is not on this project'); const head = str(b.head, 60);
    if (head && !p.heads.some((x: any) => x.head === head)) throw new Bad('Choose one of the project heads');
    await db.query(`update capex_project set tags = case when $3::text = '' then tags - $2 else jsonb_set(tags, array[$2], to_jsonb($3::text)) end where id = $1`, [p.id, b.line_id, head]); return { ok: true }; }));
  // Capitalise: journal Dr asset class ledgers / Cr CWIP, then the assets on that journal (depreciation from the put-to-use date).
  app.post('/api/capex/projects/:id/capitalise', h(async (req) => { mustEdit(req); const c = companyOf(req); const p = await one(c, req.params.id); const b: any = req.body || {};
    if (!['open', 'capitalised'].includes(p.status) || p.cwip <= 0) throw new Bad('Nothing in capital work-in-progress to capitalise');
    if (!isDate(b.date)) throw new Bad('Give the date of capitalisation'); if (b.date > todayIst()) throw new Bad('The date is still ahead');
    if (b.date < p.start_on) throw new Bad(`Capitalisation cannot be before the project started (${p.start_on.split('-').reverse().join('-')})`);
    const atDate = r2(+(await db.query(`select coalesce(sum(e.dr - e.cr), 0) n from voucher_line e join voucher v on v.id = e.voucher_id where e.ledger_id = $1 and v.status = 'posted' and v.date <= $2`, [p.ledger_id, b.date])).rows[0].n);
    const assets = (Array.isArray(b.assets) ? b.assets : []).map((a: any) => ({ name: str(a?.name, 120), class_id: a?.class_id, cost: r2(+a?.cost || 0), put_to_use: isDate(a?.put_to_use) ? a.put_to_use : b.date, location: str(a?.location, 80) || null }));
    if (!assets.length) throw new Bad('Give the assets to capitalise'); for (const a of assets) { if (!a.name) throw new Bad('Give each asset a name'); if (!(a.cost > 0)) throw new Bad(`Give the cost of ${a.name}`); }
    const total = r2(assets.reduce((s: number, a: any) => s + a.cost, 0)); if (total > p.cwip + 0.005) throw new Bad(`₹${total} is more than the ₹${p.cwip} in capital work-in-progress`);
    if (total > atDate + 0.005) throw new Bad(`On ${b.date.split('-').reverse().join('-')} only ₹${atDate} was in capital work-in-progress: date the capitalisation after the spend`);
    const dr = new Map<string, number>(); for (const a of assets) { const l = await classLedger(c, a.class_id); dr.set(l, r2((dr.get(l) ?? 0) + a.cost)); }
    const v = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: b.date, narration: `${p.number} ${p.name}: capitalised ${assets.map((a: any) => a.name).join(', ')}`.slice(0, 300),
      lines: [...[...dr.entries()].map(([ledger_id, amt]) => ({ ledger_id, dr: amt })), { ledger_id: p.ledger_id, cr: total }] });
    const made: any[] = [];
    try { for (const a of assets) { const r = await call(req, 'POST', '/api/assets', { name: a.name, class_id: a.class_id, bought_on: a.put_to_use, put_to_use: a.put_to_use, cost: a.cost, location: a.location, note: `From ${p.number} ${p.name}`, pay: { mode: 'existing', voucher_id: v.id } });
      made.push({ asset_id: r.id, code: r.code, name: a.name, cost: a.cost }); } }
    catch (e) { if (made.length) await db.query(`delete from asset where id = any($1::uuid[])`, [made.map(m => m.asset_id)]);
      await call(req, 'POST', `/api/vouchers/${v.id}/cancel`, { reason: 'Capitalisation not completed' }).catch(() => null); throw e; }
    await db.query(`insert into capex_capitalisation (project_id, date, voucher_id, amount, assets) values ($1,$2,$3,$4,$5)`, [p.id, b.date, v.id, total, JSON.stringify(made)]);
    const left = r2(p.cwip - total); if (left <= 0.005) await db.query(`update capex_project set status = 'capitalised' where id = $1`, [p.id]);
    await audit(db, req, 'capex_project', p.id, 'update', { cwip: p.cwip }, { capitalised: total, voucher: v.number }); return { voucher: v.number, assets: made, cwip_left: left }; }));
  // Undo a capitalisation booked by mistake: its assets come off the register (only if not depreciated, moved or sold) and the journal is cancelled.
  app.post('/api/capex/projects/:id/capitalisations/:cid/undo', h(async (req) => { mustEdit(req); const c = companyOf(req); const p = await one(c, req.params.id); const why = str(req.body?.reason, 200);
    if (['closed', 'cancelled'].includes(p.status)) throw new Bad(`The project is ${p.status}`); if (!why) throw new Bad('Give the reason');
    const k = (await db.query(`select k.id, k.voucher_id, k.assets, v.number from capex_capitalisation k join voucher v on v.id = k.voucher_id where k.id = $1 and k.project_id = $2`, [req.params.cid, p.id]).catch(() => ({ rows: [] }))).rows[0]; if (!k) throw new Bad('No capitalisation like that', 404);
    const ids = k.assets.map((a: any) => a.asset_id);
    const used = (await db.query(`select a.code from asset a where a.id = any($1::uuid[]) and (a.status <> 'active' or exists (select 1 from depreciation_run r, jsonb_array_elements(r.lines) l where r.company_id = $2 and r.status = 'posted' and l->>'asset_id' = a.id::text)
        or exists (select 1 from asset_move m where m.asset_id = a.id))`, [ids, c])).rows.map((r: any) => r.code);
    if (used.length) throw new Bad(`${used.join(', ')} already depreciated, moved or sold: cancel those first`, 409);
    const cl = await db.connect();
    try { await cl.query('begin'); await cl.query(`delete from asset where id = any($1::uuid[])`, [ids]); await cl.query(`delete from capex_capitalisation where id = $1`, [k.id]);
      await cl.query(`update capex_project set status = 'open' where id = $1 and status = 'capitalised'`, [p.id]); await cl.query('commit'); }
    catch (e) { await cl.query('rollback'); throw e; } finally { cl.release(); }
    try { await call(req, 'POST', `/api/vouchers/${k.voucher_id}/cancel`, { reason: `${p.number} capitalisation undone: ${why}` }); }
    catch (e) { throw new Bad(`Assets removed, but journal ${k.number} could not be cancelled: ${(e as Error).message}`, 409); }
    await audit(db, req, 'capex_project', p.id, 'update', { capitalisation: k.number, assets: k.assets.map((a: any) => a.code) }, { undone: why }); return { ok: true, voucher: k.number }; }));
  app.post('/api/capex/projects/:id/close', h(async (req) => { mustEdit(req); const c = companyOf(req); const p = await one(c, req.params.id); const note = str(req.body?.note, 300);
    if (['closed', 'cancelled'].includes(p.status)) throw new Bad(`The project is ${p.status}`); if (!note) throw new Bad('Give a closing note');
    if (p.cwip > 0.005) throw new Bad(`₹${p.cwip} is still in capital work-in-progress: capitalise it or write it off by journal first`);
    const st = p.spent > 0 ? 'closed' : 'cancelled'; await db.query(`update capex_project set status = $2, close_note = $3 where id = $1`, [p.id, st, note]);
    // UX-45: a closed project's CWIP ledger takes no new entries (vouchers refuse an inactive ledger).
    await db.query(`update ledger set is_active = false where id = (select ledger_id from capex_project where id = $1)`, [p.id]);
    await audit(db, req, 'capex_project', p.id, 'update', { status: p.status }, { status: st }); return { status: st }; }));
  app.get('/api/capex/summary', h(async (req) => { const ps = (await projects(companyOf(req))).filter((p: any) => p.status === 'open' || p.cwip > 0);
    return { open: ps.length, budget: r2(ps.reduce((a: number, p: any) => a + p.budget, 0)), spent: r2(ps.reduce((a: number, p: any) => a + p.spent, 0)), cwip: r2(ps.reduce((a: number, p: any) => a + p.cwip, 0)),
      over: ps.filter((p: any) => p.over).length, late: ps.filter((p: any) => p.late).length }; }));
}
