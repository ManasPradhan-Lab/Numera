// AI-21 Close the month. One list per month of what the books need before the month can be locked: banks reconciled,
// depreciation, recurring journals and accruals posted, GSTR-2B matched, GST set-off and payroll posted, nothing held or in suspense.
// "Run the routine" does the safe steps by itself (bank auto-match, recurring journals due, depreciation to month end); accruals,
// locking and anything needing judgement wait for a person. AI writes a short close note for the approver from the same list.
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, companyOf, mustEdit, audit, h, str } from './common.ts';
import { aiJson, aiStatus } from '../lib/ai.ts';
import { sysLedger } from './gst.ts';

type Db = pg.Pool | pg.PoolClient;
const r2 = (n: number) => Math.round(n * 100) / 100;
const SEE = ['owner', 'accountant', 'ca_reviewer', 'viewer'];
export const isMonth = (m: unknown): m is string => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export function monthEnds(m: string) {
  const [y, mm] = m.split('-').map(Number); const last = new Date(Date.UTC(y, mm, 0)).getUTCDate();
  const next = new Date(Date.UTC(y, mm, 1)).toISOString().slice(0, 10);
  const back = (k: number) => new Date(Date.UTC(y, mm - 1 - k, 1)).toISOString().slice(0, 7);
  return { from: `${m}-01`, to: `${m}-${String(last).padStart(2, '0')}`, next, prev: [back(1), back(2), back(3)] };
}
const fmt = (n: number) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dmy = (d: string) => d.split('-').reverse().join('-');

export type Task = { key: string; area: string; title: string; state: 'done' | 'todo' | 'warn' | 'na'; detail: string; go?: string; action?: { kind: 'auto' | 'approve'; label: string }; amount?: number; data?: any };

/** Accruals: expenses booked in each of the 3 months before but not in this one, at their average. */
export async function accrualProposals(db: Db, c: string, m: string) {
  const e = monthEnds(m);
  const rows = (await db.query(`
    with recursive g(id) as (select id from account_group where company_id = $1 and nature = 'E' and parent_id is null
      union all select a.id from account_group a join g on a.parent_id = g.id)
    select l.id, l.name, to_char(bl.date,'YYYY-MM') mon, sum(bl.dr - bl.cr)::float amt
    from book_line bl join ledger l on l.id = bl.ledger_id
    where bl.company_id = $1 and l.group_id in (select id from g) and l.system_code is null and bl.date between $2 and $3
    group by 1, 2, 3`, [c, `${e.prev[2]}-01`, e.to])).rows;
  const by = new Map<string, any>();
  for (const r of rows) { const x = by.get(r.id) ?? (by.set(r.id, { ledger_id: r.id, name: r.name, months: {} as Record<string, number> }), by.get(r.id)); x.months[r.mon] = r2((x.months[r.mon] || 0) + r.amt); }
  const out: any[] = [];
  for (const x of by.values()) {
    if (Math.abs(x.months[m] || 0) >= 0.01) continue;
    const past = e.prev.map(p => x.months[p] || 0); if (past.some(v => v <= 0)) continue;
    const avg = Math.round(past.reduce((s, v) => s + v, 0) / 3);
    const spread = (Math.max(...past) - Math.min(...past)) / avg;
    out.push({ ledger_id: x.ledger_id, name: x.name, amount: avg, past: e.prev.map((p, i) => ({ month: p, amount: past[i] })), steady: spread <= 0.25 });
  }
  return out.sort((a, b) => b.amount - a.amount);
}

export function registerCloseMonth(app: FastifyInstance, db: pg.Pool) {
  const call = async (req: any, method: string, url: string, payload?: any) => {
    const x = await app.inject({ method: method as any, url, payload, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const b = x.body ? JSON.parse(x.body) : {}; if (x.statusCode !== 200) throw new Bad(b.error || `${url} failed`, x.statusCode); return b;
  };
  const record = async (c: string, m: string) => (await db.query(`insert into month_close (company_id, month) values ($1,$2) on conflict (company_id, month) do update set month = excluded.month
      returning id, status, actions, memo, to_char(closed_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') closed_at, (select name from app_user where id = closed_by) closed_by`, [c, m])).rows[0];
  const peek = async (c: string, m: string) => (await db.query(`select id, status, actions, memo, to_char(closed_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') closed_at,
      (select name from app_user where id = closed_by) closed_by from month_close where company_id = $1 and month = $2`, [c, m])).rows[0] || { id: null, status: 'open', actions: [], memo: null, closed_at: null, closed_by: null };
  const log = (id: string, entry: any) => db.query(`update month_close set actions = actions || $2::jsonb, updated_at = now() where id = $1`, [id, JSON.stringify([{ at: new Date().toISOString(), ...entry }])]);

  /** BUG-26: a closed month whose lock the owner has since moved back is open again (logged), so its steps can be done. */
  async function syncStatus(req: any, c: string, m: string) {
    const rec = await peek(c, m); if (rec.status !== 'closed') return;
    const lock = (await call(req, 'GET', '/api/period')).lockDate; const to = monthEnds(m).to;
    if (lock && lock >= to) return;
    await db.query(`update month_close set status = 'open', updated_at = now() where id = $1`, [rec.id]);
    await log(rec.id, { kind: 'reopen', why: lock ? `entries unlocked: lock moved back to ${lock}` : 'entries unlocked: lock removed' });
  }

  async function tasks(req: any, c: string, m: string) {
    await syncStatus(req, c, m);
    const e = monthEnds(m); const out: Task[] = []; const rec = await peek(c, m);
    const one = async (sql: string, a: unknown[] = []) => (await db.query(sql, [c, ...a])).rows;

    // Banks
    const banks = await call(req, 'GET', '/api/bank/ledgers');
    for (const b of banks) {
      const r = await call(req, 'GET', `/api/bank/${b.id}/reco?to=${e.to}`);
      const unm = r.unmatchedStatement.length; const old = r.lines.filter((l: any) => !l.bank_date && l.date < e.from).length;
      const sb = r.statementBalance; const covered = sb && sb.date >= new Date(Date.parse(e.to) - 7 * 864e5).toISOString().slice(0, 10);
      const state = !sb ? 'warn' : unm ? 'todo' : Math.abs(sb.difference) >= 0.01 ? 'todo' : !covered ? 'warn' : 'done';
      const detail = !sb ? `No bank statement imported up to ${dmy(e.to)}: import it on BR01 to reconcile.`
        : [unm ? `${unm} statement line${unm > 1 ? 's' : ''} not matched to an entry` : '', Math.abs(sb.difference) >= 0.01 ? `books and statement differ by ${fmt(sb.difference)} on ${dmy(sb.date)}` : '',
          !covered ? `statement only up to ${dmy(sb.date)}` : '', old ? `${old} entr${old > 1 ? 'ies' : 'y'} from earlier months still not through the bank` : ''].filter(Boolean).join('; ') || `Reconciled to ${dmy(sb.date)}`;
      out.push({ key: `bank:${b.id}`, area: 'Banks', title: `Reconcile ${b.name}`, state, detail, go: 'BR01', action: unm ? { kind: 'auto', label: 'Auto-match' } : undefined, data: { unmatched: unm, notCredited: r.notCredited, notPresented: r.notPresented } });
    }
    // Depreciation
    const assets = (await one(`select count(*)::int n from asset where company_id = $1 and status = 'active' and put_to_use <= $2`, [e.to]))[0].n;
    if (assets) {
      const d = await call(req, 'GET', `/api/assets/depreciation?to=${e.to}`);
      const last = d.runs.find((r: any) => r.status === 'posted');
      const done = last && last.date_to >= e.to;
      out.push({ key: 'depreciation', area: 'Assets', title: 'Post depreciation', state: done ? 'done' : d.preview?.total ? 'todo' : 'done',
        detail: done ? `Posted to ${dmy(last.date_to)} (${last.voucher})` : d.preview?.total ? `${fmt(d.preview.total)} on ${d.preview.rows.length} assets, ${dmy(d.preview.from)} to ${dmy(e.to)}` : (d.error || 'Nothing to post'),
        go: 'DEP1', amount: d.preview?.total || 0, action: !done && d.preview?.total ? { kind: 'auto', label: 'Post' } : undefined });
    }
    // Recurring journals due
    const due = await one(`select name, to_char(next_date,'YYYY-MM-DD') next_date from recurring_journal where company_id = $1 and status = 'active' and next_date <= $2 order by next_date`, [e.to]);
    const anyRj = (await one(`select count(*)::int n from recurring_journal where company_id = $1 and status = 'active'`))[0].n;
    if (anyRj) out.push({ key: 'recurring', area: 'Journals', title: 'Post recurring journals', state: due.length ? 'todo' : 'done',
      detail: due.length ? due.map((r: any) => `${r.name} (due ${dmy(r.next_date)})`).join('; ') : 'None due this month', go: 'RE01', action: due.length ? { kind: 'auto', label: 'Post' } : undefined });
    // Accruals
    const made = new Map<string, any>((rec.actions || []).filter((a: any) => a.kind === 'accrual' && !a.error).map((a: any) => [a.ledger_id, a]));
    const props = await accrualProposals(db, c, m);
    // An accrual made here books the expense in the month, so it is no longer proposed: show it as done.
    for (const [lid, a] of made) if (!props.some(p => p.ledger_id === lid)) props.push({ ledger_id: lid, name: a.name, amount: a.amount, past: [], steady: true });
    for (const p of props) {
      const done = made.has(p.ledger_id); if (done) p.amount = made.get(p.ledger_id).amount;
      out.push({ key: `accrual:${p.ledger_id}`, area: 'Accruals', title: `Accrue ${p.name}`, state: done ? 'done' : 'todo', amount: p.amount,
        detail: done ? `Accrued ${fmt(p.amount)} (${made.get(p.ledger_id).voucher}), reversed on ${dmy(e.next)} (${made.get(p.ledger_id).reversal})` : `Booked every month (${p.past.map((x: any) => fmt(x.amount)).join(', ')}) but not in ${m}: accrue ${fmt(p.amount)}${p.steady ? '' : ' (amounts vary: check the bill)'}`,
        action: done ? undefined : { kind: 'approve', label: 'Accrue' }, data: p });
    }
    // GST
    const regs = await one(`select gstin, reg_type from gst_registration where company_id = $1 order by valid_from`);
    for (const g of regs) {
      if (g.reg_type === 'composition') continue;
      try {
        const t = await call(req, 'GET', `/api/gst/gstr2b?gstin=${g.gstin}&period=${m}`);
        const bad = t.counts.mismatch + t.counts.twoOnly;
        out.push({ key: `2b:${g.gstin}`, area: 'GST', title: `Match GSTR-2B (${g.gstin})`, state: !t.uploaded ? 'warn' : bad ? 'warn' : 'done', go: 'G2B1',
          detail: !t.uploaded ? 'GSTR-2B not uploaded for this month' : bad ? `${t.counts.mismatch} mismatched, ${t.counts.twoOnly} in 2B only, ${t.counts.booksOnly} in books only` : `All ${t.counts.matched} matched${t.counts.booksOnly ? `; ${t.counts.booksOnly} bills not reported yet` : ''}` });
      } catch (x: any) { out.push({ key: `2b:${g.gstin}`, area: 'GST', title: `Match GSTR-2B (${g.gstin})`, state: 'warn', detail: x.message, go: 'G2B1' }); }
      const so = await one(`select v.number from gst_setoff so join voucher v on v.id = so.voucher_id where so.company_id = $1 and so.gstin = $2 and so.period = $3 and v.status = 'posted'`, [g.gstin, m]);
      const sales = (await one(`select count(*)::int n from voucher v where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and v.doc->'supplier'->>'gstin' = $4`, [e.from, e.to, g.gstin]))[0].n;
      out.push({ key: `setoff:${g.gstin}`, area: 'GST', title: `GSTR-3B set-off (${g.gstin})`, state: so.length ? 'done' : sales ? 'todo' : 'na', go: 'G3B1',
        detail: so.length ? `Set-off journal ${so[0].number} posted` : sales ? 'Set-off journal not posted yet: post it from GSTR-3B after filing' : 'No GST invoices this month' });
    }
    // Payroll
    const staff = (await one(`select count(*)::int n from employee where company_id = $1 and doj <= $2 and (dol is null or dol >= $3)`, [e.to, e.from]))[0].n;
    if (staff) {
      const run = (await one(`select status from payroll_run where company_id = $1 and month = $2 and status <> 'cancelled'`, [m]))[0];
      out.push({ key: 'payroll', area: 'Payroll', title: 'Post payroll', state: run?.status === 'posted' ? 'done' : 'todo', go: 'PY01',
        detail: !run ? `Payroll for ${staff} employee${staff > 1 ? 's' : ''} not run` : run.status === 'posted' ? 'Posted' : 'Run but not posted' });
    }
    // Held entries and suspense
    const held = (await one(`select count(*)::int n from voucher v where v.company_id = $1 and v.date between $2 and $3 and v.status = 'posted' and v.is_optional`, [e.from, e.to]))[0].n;
    out.push({ key: 'held', area: 'Books', title: 'Held (optional) entries', state: held ? 'warn' : 'done', go: 'DB01', detail: held ? `${held} entr${held > 1 ? 'ies are' : 'y is'} held: post or delete them` : 'None held' });
    const susp = (await one(`select coalesce(sum(bl.dr - bl.cr), 0)::float b from book_line bl join ledger l on l.id = bl.ledger_id join account_group g on g.id = l.group_id
      where bl.company_id = $1 and g.code = 'susp' and bl.date <= $2`, [e.to]))[0].b;
    out.push({ key: 'suspense', area: 'Books', title: 'Suspense cleared', state: Math.abs(susp) >= 0.01 ? 'warn' : 'done', go: 'TB01', detail: Math.abs(susp) >= 0.01 ? `${fmt(Math.abs(susp))} ${susp > 0 ? 'Dr' : 'Cr'} in suspense at month end` : 'Nothing in suspense' });
    // Lock
    const lock = (await call(req, 'GET', '/api/period')).lockDate;
    out.push({ key: 'lock', area: 'Close', title: `Lock entries up to ${dmy(e.to)}`, state: lock && lock >= e.to ? 'done' : 'todo', go: 'PC02',
      detail: lock && lock >= e.to ? `Locked up to ${dmy(lock)}` : lock ? `Locked up to ${dmy(lock)} only` : 'Not locked', action: lock && lock >= e.to ? undefined : { kind: 'approve', label: 'Close and lock' } });

    const count = (s: string) => out.filter(t => t.state === s).length;
    return { month: m, from: e.from, to: e.to, status: rec.status, closed_at: rec.closed_at, closed_by: rec.closed_by, memo: rec.memo, actions: rec.actions, tasks: out,
      counts: { done: count('done'), todo: count('todo'), warn: count('warn') } };
  }

  async function doOne(req: any, c: string, m: string, key: string, rec: any) {
    const e = monthEnds(m);
    if (key.startsWith('bank:')) { const r = await call(req, 'POST', `/api/bank/${key.slice(5)}/auto-match`); return { matched: r.matched, left: r.left }; }
    if (key === 'depreciation') { const r = await call(req, 'POST', '/api/assets/depreciation', { to: e.to }); return { voucher: r.voucher, amount: r.amount }; }
    if (key === 'recurring') { const r = await call(req, 'POST', '/api/recurring-journals/run', { upto: e.to }); return { made: r.made.length, failed: r.failed.length, vouchers: r.made.map((x: any) => x.number).filter(Boolean) }; }
    if (key.startsWith('accrual:')) {
      const lid = key.slice(8); if ((rec.actions || []).some((a: any) => a.kind === 'accrual' && a.ledger_id === lid && !a.error)) throw new Bad('Already accrued for this month', 409);
      const p = (await accrualProposals(db, c, m)).find(x => x.ledger_id === lid); if (!p) throw new Bad('No accrual is due for that ledger', 404);
      const amount = req.body?.amount != null ? r2(Number(req.body.amount)) : p.amount; if (!(amount > 0)) throw new Bad('Enter the amount to accrue');
      // BUG-25: the reversal on the 1st must be possible before the accrual is posted. At the year end (March) the next financial
      // year is opened for it, as Year-End Close would; a closed year refuses the accrual before anything is posted.
      let fy = (await db.query(`select status from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, e.next])).rows[0];
      if (!fy) {
        const cur = (await db.query(`select to_char(ends_on,'YYYY-MM-DD') ends_on from fiscal_year where company_id = $1 and $2::date between starts_on and ends_on`, [c, e.to])).rows[0];
        if (cur?.ends_on === e.to) {
          await db.query(`insert into fiscal_year (company_id, label, starts_on, ends_on) values ($1, fy_label(($2::date + 1)), $2::date + 1, ($2::date + interval '1 year')::date) on conflict (company_id, starts_on) do nothing`, [c, e.to]);
          await audit(db, req, 'fiscal_year', c, 'insert', null, { opened_from: 'month close accrual', starts_on: e.next });
          fy = { status: 'open' };
        }
      }
      if (!fy || fy.status === 'closed') throw new Bad(`The accrual is reversed on ${dmy(e.next)}, which is ${fy ? 'in a closed financial year' : 'outside every financial year'}; nothing was posted.`);
      const pay = await sysLedger(db, c, 'exp_payable', 'Expenses Payable', 'prov');
      const a = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: e.to, narration: `Accrual: ${p.name} for ${m} (bill not yet booked); reversed on ${dmy(e.next)}`, lines: [{ ledger_id: lid, dr: amount }, { ledger_id: pay, cr: amount }] });
      let b: any;
      try { b = await call(req, 'POST', '/api/vouchers', { type: 'journal', date: e.next, narration: `Reversal of accrual ${a.number}: ${p.name} for ${m}`, lines: [{ ledger_id: pay, dr: amount }, { ledger_id: lid, cr: amount }] }); }
      catch (x: any) { await call(req, 'POST', `/api/vouchers/${a.id}/cancel`, { reason: 'Reversal could not be posted' }).catch(() => null); throw new Bad(`The reversal could not be posted, so the accrual was cancelled: ${x.message}`); }
      return { kind: 'accrual', ledger_id: lid, name: p.name, amount, voucher: a.number, reversal: b.number };
    }
    throw new Bad('This step is done on its own screen', 400);
  }

  app.get('/api/close/:month', h(async (req) => {
    const c = companyOf(req); if (!SEE.includes(req.user.role)) throw new Bad('Your role cannot see this', 403);
    if (!isMonth(req.params.month)) throw new Bad('Month as YYYY-MM');
    const t = await tasks(req, c, req.params.month); const st = await aiStatus(db, c);
    return { ...t, ai: { ready: st.ready, reason: st.reason } };
  }));

  // The routine: every safe automatic step at once. Accruals and locking wait for a person.
  app.post('/api/close/:month/run', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const m = req.params.month; if (!isMonth(m)) throw new Bad('Month as YYYY-MM');
    const t = await tasks(req, c, m); if (t.status === 'closed') throw new Bad('This month is closed');
    const rec = await record(c, m); const done: any[] = [];
    for (const k of t.tasks.filter(x => x.action?.kind === 'auto' && x.state !== 'done')) {
      try { const r = await doOne(req, c, m, k.key, rec); done.push({ key: k.key, title: k.title, ...r }); await log(rec.id, { kind: 'auto', key: k.key, by: req.user.id, ...r }); }
      catch (x: any) { done.push({ key: k.key, title: k.title, error: x.message }); await log(rec.id, { kind: 'auto', key: k.key, by: req.user.id, error: x.message }); }
    }
    await audit(db, req, 'month_close', rec.id, 'update', null, { run: m, steps: done.length });
    return { done, ...(await tasks(req, c, m)) };
  }));

  // One step, approved by a person (accruals with an amount they may change).
  app.post('/api/close/:month/do', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const m = req.params.month; if (!isMonth(m)) throw new Bad('Month as YYYY-MM');
    await syncStatus(req, c, m); const rec = await record(c, m); if (rec.status === 'closed') throw new Bad('This month is closed');
    const key = str(req.body?.key, 80); const r = await doOne(req, c, m, key, rec);
    await log(rec.id, { key, by: req.user.id, ...r }); await audit(db, req, 'month_close', rec.id, 'update', null, { key, ...r });
    return { result: r, ...(await tasks(req, c, m)) };
  }));

  // Close: lock entries up to the month end. Open items need a reason to close over them.
  app.post('/api/close/:month/close', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const m = req.params.month; if (!isMonth(m)) throw new Bad('Month as YYYY-MM');
    const t = await tasks(req, c, m); if (t.status === 'closed') throw new Bad('This month is already closed', 409);
    const open = t.tasks.filter(x => x.state === 'todo' && x.key !== 'lock'); const note = str(req.body?.note, 500);
    if (open.length && !note) throw new Bad(`${open.length} step${open.length > 1 ? 's are' : ' is'} not done (${open.map(x => x.title).join(', ')}). Finish them, or give the reason to close anyway.`);
    const e = monthEnds(m); const lock = (await call(req, 'GET', '/api/period')).lockDate;
    if (!lock || lock < e.to) await call(req, 'PUT', '/api/period/lock', { lock_date: e.to });
    const rec = await record(c, m);
    await db.query(`update month_close set status = 'closed', closed_by = $2, closed_at = now(), note = $3, updated_at = now() where id = $1`, [rec.id, req.user.id, note || null]);
    await log(rec.id, { kind: 'close', by: req.user.id, open: open.map(x => x.key), note: note || null });
    await audit(db, req, 'month_close', rec.id, 'update', { status: 'open' }, { status: 'closed', open: open.length, note });
    return tasks(req, c, m);
  }));

  // A short close note for the approver, from the same list (AI).
  app.post('/api/close/:month/memo', h(async (req) => {
    mustEdit(req); const c = companyOf(req); const m = req.params.month; if (!isMonth(m)) throw new Bad('Month as YYYY-MM');
    const t = await tasks(req, c, m);
    const facts = { month: m, steps: t.tasks.map(x => ({ area: x.area, step: x.title, state: x.state, detail: x.detail, amount: x.amount ?? null })), done_this_month: (t.actions || []).slice(-30) };
    const { out, model } = await aiJson<any>(db, req, 'close_memo', {
      system: `You write the month-end close note for the owner of an Indian small business, from the close checklist of their accounting software.
Use only the steps given; do not invent figures. Plain English, short sentences, rupee amounts as given. Say what is done, what is still open in order of importance (what blocks the close first), who should act (accountant, owner, CA), and any risk (unreconciled bank, unmatched GST credit, suspense, held entries).`,
      content: [{ type: 'text', text: JSON.stringify(facts) }], effort: 'low',
      schema: { type: 'object', additionalProperties: false, required: ['headline', 'done', 'open', 'risks'], properties: { headline: { type: 'string' }, done: { type: 'array', items: { type: 'string' } },
        open: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['step', 'who', 'why'], properties: { step: { type: 'string' }, who: { type: 'string' }, why: { type: 'string' } } } },
        risks: { type: 'array', items: { type: 'string' } } } },
    });
    const rec = await record(c, m);
    await db.query(`update month_close set memo = $2, memo_model = $3, updated_at = now() where id = $1`, [rec.id, out, model]);
    return { memo: out };
  }));
}
