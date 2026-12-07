// IA-01..03 Internal audit: risk and control matrix with control tests and checks Numera runs on the books (IA-01, internal financial controls),
// CARO 2020 checklist clause by clause with evidence from the books (IA-02), duties (segregation) conflicts by role and by what users actually did,
// and audit queries raised, answered and closed (IA-03).
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { Bad, audit, companyOf, h, mustEdit, str, todayIst } from './common.ts';
import { setting } from './settings.ts';

const r2 = (n: number) => Math.round(n * 100) / 100;
const isDate = (v: any): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const AUDITORS = ['owner', 'accountant', 'ca_reviewer'];
const mustAudit = (req: any) => { if (!AUDITORS.includes(req.user?.role)) throw new Bad('Your role can view but not change this', 403); };
export const fyOf = (d: string) => { const y = +d.slice(0, 4) - (d.slice(5) < '04-01' ? 1 : 0); return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
const validFy = (v: any) => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) && +v.slice(5) === (+v.slice(0, 4) + 1) % 100;
const fyDates = (fy: string) => ({ from: `${fy.slice(0, 4)}-04-01`, to: `${+fy.slice(0, 4) + 1}-03-31` });

/** The starting control library for a company of this size: process, risk, control and how it is tested. */
export const LIBRARY: [string, string, string, string, string, string, string, string | null][] = [
  // code, process, risk, control, type, nature, frequency, system check
  ['R2R-01', 'Record to report', 'Entries changed after the month is reported', 'Books are locked after each month is closed and reviewed', 'preventive', 'automated', 'monthly', 'lock_date'],
  ['R2R-02', 'Record to report', 'Posted entries altered without trail', 'Every change to a posted entry is logged with user and time and reviewed monthly', 'detective', 'automated', 'monthly', 'voucher_edits'],
  ['R2R-03', 'Record to report', 'Journal entries hide errors or fraud', 'Manual journals above ₹1 lakh are reviewed by the finance head', 'detective', 'manual', 'monthly', null],
  ['P2P-01', 'Procure to pay', 'Purchases not authorised', 'Purchase orders above the limit are approved by someone other than the maker', 'preventive', 'it_dependent', 'each', 'po_self_approval'],
  ['P2P-02', 'Procure to pay', 'A supplier bill is booked or paid twice', 'Same supplier bill number is refused or flagged', 'preventive', 'automated', 'each', 'duplicate_bills'],
  ['P2P-03', 'Procure to pay', 'Payments to fictitious or blocked suppliers', 'New suppliers are approved with documents before they are paid; blocked suppliers cannot get orders', 'preventive', 'it_dependent', 'each', null],
  ['P2P-04', 'Procure to pay', 'Goods paid for but not received', 'Bills are matched with the order and goods receipt before payment', 'preventive', 'manual', 'each', null],
  ['O2C-01', 'Order to cash', 'Sales below cost or below agreed margin', 'Sales below the minimum margin are flagged (Margin Guard) and reviewed weekly', 'detective', 'automated', 'weekly', null],
  ['O2C-02', 'Order to cash', 'Credit given beyond limit', 'Customer credit limits are checked before invoicing', 'preventive', 'it_dependent', 'each', null],
  ['O2C-03', 'Order to cash', 'Receivables not followed up', 'Ageing is reviewed monthly and overdue customers are chased', 'detective', 'manual', 'monthly', null],
  ['INV-01', 'Inventory', 'Stock in books differs from stock on the floor', 'Physical stock count at least each quarter, differences approved', 'detective', 'manual', 'quarterly', 'stock_count'],
  ['INV-02', 'Inventory', 'Stock goes out without a document', 'Negative stock is not allowed', 'preventive', 'automated', 'each', 'negative_stock'],
  ['TRY-01', 'Treasury', 'Bank balance in books is wrong', 'Each bank account is reconciled every month', 'detective', 'manual', 'monthly', null],
  ['TRY-02', 'Treasury', 'Loan covenants breached unnoticed', 'Covenants and drawing power are checked monthly before the bank statement goes', 'detective', 'it_dependent', 'monthly', null],
  ['PAY-01', 'Payroll', 'Pay to people who have left or to wrong amounts', 'Payroll is approved by HR and finance; exits stop pay in the month', 'preventive', 'manual', 'monthly', null],
  ['FA-01', 'Fixed assets', 'Assets in the register do not exist', 'Physical verification of fixed assets each year', 'detective', 'manual', 'yearly', null],
  ['TAX-01', 'Statutory compliance', 'GST, TDS or PF paid late or wrong', 'Compliance calendar is reviewed weekly; returns are checked before filing', 'preventive', 'manual', 'weekly', null],
];

/** CARO 2020 paragraph 3: clause, subject, what the auditor reports on. */
export const CARO: [string, string, string][] = [
  ['3(i)', 'Property, plant and equipment', 'Proper records of PPE and intangibles; physical verification at reasonable intervals; title deeds of immovable property in the company\'s name; revaluation; benami proceedings.'],
  ['3(ii)', 'Inventory and working capital', 'Physical verification of inventory at reasonable intervals, discrepancies of 10% or more dealt with; where working capital limits above ₹5 crore are sanctioned on current assets, quarterly returns to banks agree with the books.'],
  ['3(iii)', 'Loans, advances, guarantees and investments', 'Investments, guarantees, security, loans or advances to companies, firms, LLPs or others: terms not prejudicial, repayment regular, overdue amounts, renewals, loans repayable on demand.'],
  ['3(iv)', 'Sections 185 and 186', 'Loans, investments, guarantees and security comply with sections 185 and 186 of the Companies Act, 2013.'],
  ['3(v)', 'Deposits', 'Deposits or deemed deposits accepted comply with RBI directions and sections 73 to 76.'],
  ['3(vi)', 'Cost records', 'Cost records kept where required under section 148(1).'],
  ['3(vii)', 'Statutory dues', 'GST, PF, ESI, income tax, customs, cess and other dues deposited regularly; undisputed dues outstanding over six months; disputed dues not deposited, with forum.'],
  ['3(viii)', 'Unrecorded income', 'Transactions not in the books surrendered or disclosed as income in tax assessments, and whether now recorded.'],
  ['3(ix)', 'Borrowings', 'Default in repayment of loans or interest; wilful defaulter; term loans used for their purpose; short-term funds not used for long-term purposes; funds raised for subsidiaries.'],
  ['3(x)', 'Raising of money', 'Money from public issue used for its purpose; preferential allotment or private placement complies with section 42 and 62.'],
  ['3(xi)', 'Fraud', 'Fraud by or on the company noticed or reported; report under section 143(12) in Form ADT-4; whistle-blower complaints considered.'],
  ['3(xii)', 'Nidhi company', 'Nidhi company compliance with net owned funds and deposits ratio.'],
  ['3(xiii)', 'Related party transactions', 'Transactions with related parties comply with sections 177 and 188 and are disclosed.'],
  ['3(xiv)', 'Internal audit', 'An internal audit system commensurate with size and nature of business; internal audit reports considered.'],
  ['3(xv)', 'Non-cash transactions with directors', 'Non-cash transactions with directors or persons connected with them and section 192 compliance.'],
  ['3(xvi)', 'RBI registration', 'Registration under section 45-IA of the RBI Act where required; core investment company conditions.'],
  ['3(xvii)', 'Cash losses', 'Cash losses in the year and in the previous year, with amounts.'],
  ['3(xviii)', 'Resignation of auditors', 'Resignation of the statutory auditors in the year and issues raised by them.'],
  ['3(xix)', 'Ability to meet liabilities', 'Material uncertainty on meeting liabilities due within a year, from ageing and expected dates of realisation of assets.'],
  ['3(xx)', 'CSR', 'Unspent CSR amount transferred to a Schedule VII fund or the unspent CSR account within time.'],
  ['3(xxi)', 'Group companies', 'Qualifications or adverse remarks in CARO reports of companies in the consolidated statements.'],
];

/** What each role may do, for the duties check. */
export const POWERS: Record<string, string[]> = {
  owner: ['suppliers', 'payments', 'journals', 'approve_po', 'purchase', 'settings', 'lock', 'payroll'],
  accountant: ['suppliers', 'payments', 'journals', 'approve_po', 'purchase', 'settings', 'lock', 'payroll'],
  purchase: ['purchase', 'approve_po'], sales: ['sales'], store: ['stock'], ca_reviewer: ['review'], viewer: [], guard: [], employee: [],
};
const CONFLICTS: [string, string, string][] = [
  ['suppliers', 'payments', 'Can add a supplier and also pay it'],
  ['purchase', 'approve_po', 'Can raise a purchase order and also approve it'],
  ['journals', 'lock', 'Can post journals and also move the period lock'],
  ['payroll', 'payments', 'Can run payroll and also pay it'],
];

export function registerInternalAudit(app: FastifyInstance, db: pg.Pool) {
  const get = async (req: any, url: string) => { const x = await app.inject({ method: 'GET', url, headers: { cookie: req.headers.cookie || '', authorization: req.headers.authorization || '' } });
    const b = x.body ? JSON.parse(x.body) : {}; if (x.statusCode !== 200) throw new Bad(b.error || `${url} failed`, x.statusCode); return b; };
  const who = (req: any) => req.user?.name || req.user?.email || 'User';

  // ---------- checks Numera runs on the books ----------
  const CHECKS: Record<string, (c: string) => Promise<{ ok: boolean; detail: string }>> = {
    lock_date: async c => { const l = await setting(db, c, 'acc.lock_date').catch(() => null); const d = typeof l === 'string' && isDate(l) ? l : null; const gap = d ? days(d, todayIst()) : null;
      return { ok: gap != null && gap <= 45, detail: d ? `Books locked up to ${d.split('-').reverse().join('-')} (${gap} days ago)` : 'Books are not locked for any period' }; },
    voucher_edits: async c => { const n = +(await db.query(`select count(*)::int n from audit_log where company_id = $1 and entity = 'voucher' and action = 'update' and at > now() - interval '90 days'`, [c])).rows[0].n;
      return { ok: true, detail: `${n} changes to entries in the last 90 days, all in the edit log` }; },
    po_self_approval: async c => { const n = +(await db.query(`select count(*)::int n from trade_doc where company_id = $1 and kind = 'purchase_order' and approved_by is not null and approved_by = created_by and approval = 'approved' and date > current_date - 90`, [c]).catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n;
      return { ok: n === 0, detail: n ? `${n} purchase orders in 90 days were approved by the person who made them` : 'No purchase order approved by its maker in 90 days' }; },
    duplicate_bills: async c => { const n = (await db.query(`select v.party_ledger_id, lower(v.ref_no) r from voucher v join voucher_type vt on vt.id = v.voucher_type_id where v.company_id = $1 and vt.base_type = 'purchase' and v.status = 'posted' and coalesce(v.ref_no,'') <> '' group by 1, 2 having count(*) > 1`, [c])).rows.length;
      return { ok: n === 0, detail: n ? `${n} supplier bill numbers are booked more than once` : 'No supplier bill number booked twice' }; },
    stock_count: async c => { const d = (await db.query(`select to_char(max(date),'YYYY-MM-DD') d from stock_doc where company_id = $1 and kind = 'count' and status = 'posted'`, [c])).rows[0].d;
      return { ok: !!d && days(d, todayIst()) <= 100, detail: d ? `Last physical count ${d.split('-').reverse().join('-')}` : 'No physical stock count entered' }; },
    negative_stock: async c => { const v = await setting(db, c, 'inv.allow_negative_stock').catch(() => null); const allowed = v === true || v === 'true';
      return { ok: !allowed, detail: allowed ? 'Negative stock is allowed in Settings' : 'Negative stock is not allowed' }; },
  };

  // ---------- IA-01 risk and control matrix ----------
  const seed = async (c: string) => { if ((await db.query(`select 1 from risk_control where company_id = $1 limit 1`, [c])).rowCount) return;
    for (const [code, process, risk, control, type, nature, freq, sys] of LIBRARY)
      await db.query(`insert into risk_control (company_id, code, process, risk, control, control_type, nature, frequency, system_check) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict do nothing`, [c, code, process, risk, control, type, nature, freq, sys]); };
  const controls = async (c: string) => { await seed(c);
    const rows = (await db.query(`select k.id, k.code, k.process, k.risk, k.control, k.control_type, k.nature, k.frequency, k.owner, k.is_key, k.system_check, k.test_steps, k.active,
        (select json_build_object('id', t.id, 'period', t.period, 'tested_on', to_char(t.tested_on,'YYYY-MM-DD'), 'tester', t.tester, 'sample_size', t.sample_size, 'exceptions', t.exceptions, 'result', t.result, 'note', t.note, 'action', t.action)
          from control_test t where t.control_id = k.id order by t.tested_on desc, t.created_at desc limit 1) last_test,
        (select count(*)::int from control_test t where t.control_id = k.id) tests
      from risk_control k where k.company_id = $1 order by k.process, k.code`, [c])).rows;
    for (const r of rows) r.system = r.system_check && CHECKS[r.system_check] && r.active ? await CHECKS[r.system_check](c).catch(() => null) : null;
    return rows.map((r: any) => ({ ...r, state: !r.active ? 'inactive' : r.last_test ? (r.last_test.result === 'effective' ? 'effective' : 'deficient') : r.system ? (r.system.ok ? 'system_ok' : 'system_flag') : 'not_tested' })); };
  app.get('/api/audit/controls', h(async (req) => { const c = companyOf(req); const rows = await controls(c);
    const by = new Map<string, any>(); for (const r of rows.filter((x: any) => x.active)) { const p = by.get(r.process) ?? { process: r.process, controls: 0, effective: 0, deficient: 0, not_tested: 0 }; p.controls++;
      if (r.state === 'effective' || r.state === 'system_ok') p.effective++; else if (r.state === 'deficient' || r.state === 'system_flag') p.deficient++; else p.not_tested++; by.set(r.process, p); }
    return { rows, processes: [...by.values()] }; }));
  const cleanControl = (b: any) => { const process = str(b.process), risk = str(b.risk), control = str(b.control); if (!process || !risk || !control) throw new Bad('Give the process, the risk and the control');
    return { process, risk, control, type: b.control_type === 'detective' ? 'detective' : 'preventive', nature: ['manual', 'automated', 'it_dependent'].includes(b.nature) ? b.nature : 'manual',
      freq: ['each', 'daily', 'weekly', 'monthly', 'quarterly', 'yearly'].includes(b.frequency) ? b.frequency : 'monthly', owner: str(b.owner) || null, key: b.is_key !== false, steps: str(b.test_steps) || null, active: b.active !== false,
      sys: b.system_check && CHECKS[b.system_check] ? b.system_check : null }; };
  app.post('/api/audit/controls', h(async (req) => { mustAudit(req); const c = companyOf(req); await seed(c); const x = cleanControl(req.body || {});
    const code = str(req.body?.code)?.toUpperCase() || `C-${String(+(await db.query(`select count(*)::int n from risk_control where company_id = $1`, [c])).rows[0].n + 1).padStart(2, '0')}`;
    const r = (await db.query(`insert into risk_control (company_id, code, process, risk, control, control_type, nature, frequency, owner, is_key, system_check, test_steps, active) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
      [c, code, x.process, x.risk, x.control, x.type, x.nature, x.freq, x.owner, x.key, x.sys, x.steps, x.active]).catch(e => { if (e.code === '23505') throw new Bad(`Code ${code} is already used`, 409); throw e; })).rows[0];
    await audit(db, req, 'risk_control', r.id, 'insert', null, { code, control: x.control }); return { id: r.id, code }; }));
  app.put('/api/audit/controls/:id', h(async (req) => { mustAudit(req); const c = companyOf(req); const x = cleanControl(req.body || {});
    const r = await db.query(`update risk_control set process=$3, risk=$4, control=$5, control_type=$6, nature=$7, frequency=$8, owner=$9, is_key=$10, system_check=$11, test_steps=$12, active=$13 where id = $1 and company_id = $2`,
      [req.params.id, c, x.process, x.risk, x.control, x.type, x.nature, x.freq, x.owner, x.key, x.sys, x.steps, x.active]).catch(() => ({ rowCount: 0 }));
    if (!r.rowCount) throw new Bad('No control like that', 404); await audit(db, req, 'risk_control', req.params.id, 'update', null, { control: x.control, active: x.active }); return { ok: true }; }));
  app.post('/api/audit/controls/:id/tests', h(async (req) => { mustAudit(req); const c = companyOf(req); const b: any = req.body || {};
    const k = (await db.query(`select id, code from risk_control where id = $1 and company_id = $2`, [req.params.id, c]).catch(() => ({ rows: [] }))).rows[0]; if (!k) throw new Bad('No control like that', 404);
    const result = ['effective', 'deficient', 'significant', 'material_weakness'].includes(b.result) ? b.result : null; if (!result) throw new Bad('Choose the result of the test');
    const period = str(b.period); if (!period) throw new Bad('Give the period tested, like "Q3 2026-27"');
    if (b.tested_on && (!isDate(b.tested_on) || b.tested_on > todayIst())) throw new Bad('The test date cannot be in the future');
    const size = Math.round(+b.sample_size || 0), exc = Math.round(+b.exceptions || 0); if (size < 0 || exc < 0 || exc > size) throw new Bad('Exceptions cannot be more than the sample');
    if (result === 'effective' && exc > 0 && !str(b.note)) throw new Bad('Explain why the control is effective despite exceptions');
    if (result !== 'effective' && !str(b.action)) throw new Bad('Give the remediation agreed for the deficiency');
    const id = (await db.query(`insert into control_test (company_id, control_id, period, tested_on, tester, sample_size, exceptions, result, note, action) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [c, k.id, period, isDate(b.tested_on) ? b.tested_on : todayIst(), str(b.tester) || who(req), size, exc, result, str(b.note) || null, str(b.action) || null])).rows[0].id;
    await audit(db, req, 'control_test', id, 'insert', null, { control: k.code, result }); return { id }; }));

  // ---------- IA-02 CARO 2020 ----------
  const evidence = async (req: any, c: string, fy: string): Promise<Record<string, string[]>> => {
    const { from, to } = fyDates(fy); const end = to < todayIst() ? to : todayIst(); const e: Record<string, string[]> = {}; const q = (s: string, a: any[]) => db.query(s, a).then(r => r.rows).catch(() => []);
    const fa = (await q(`select count(*)::int n, coalesce(sum(cost),0)::float cost from asset where company_id = $1 and status = 'active'`, [c]))[0];
    const dep = (await q(`select to_char(max(date_to),'DD-MM-YYYY') d from depreciation_run where company_id = $1 and status <> 'cancelled'`, [c]))[0];
    e['3(i)'] = [`Fixed asset register: ${fa?.n ?? 0} assets in use, cost ₹${(fa?.cost ?? 0).toLocaleString('en-IN')}`, dep?.d ? `Depreciation run up to ${dep.d}` : 'No depreciation run yet'];
    const cnt = (await q(`select count(*)::int n, to_char(max(date),'DD-MM-YYYY') d from stock_doc where company_id = $1 and kind = 'count' and status = 'posted' and date between $2 and $3`, [c, from, end]))[0];
    const wc = (await q(`select coalesce(sum(sanction),0)::float s from borrowing where company_id = $1 and kind in ('cash_credit','overdraft','wcdl') and status = 'active'`, [c]))[0]?.s ?? 0;
    const dps = (await q(`select count(*)::int n from dp_statement where company_id = $1 and status = 'submitted' and as_on between $2 and $3`, [c, from, end]))[0]?.n ?? 0;
    e['3(ii)'] = [cnt?.n ? `${cnt.n} physical stock counts in the year, last on ${cnt.d}` : 'No physical stock count entered in the year', `Working capital limits ₹${wc.toLocaleString('en-IN')}${wc > 5e7 ? ' (above ₹5 crore: quarterly returns to banks needed)' : ' (not above ₹5 crore)'}; ${dps} drawing power statements submitted in the year`];
    const la = await q(`select l.name, (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id and b.date <= $2),0))::float bal from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'la'`, [c, end]);
    const given = la.filter((x: any) => x.bal > 0.5); e['3(iii)'] = given.length ? given.slice(0, 6).map((x: any) => `${x.name}: ₹${r2(x.bal).toLocaleString('en-IN')} outstanding`) : ['No loans or advances outstanding in Loans and Advances (Asset)'];
    const prod = (await q(`select count(*)::int n from stock_doc where company_id = $1 and kind = 'journal' and purpose in ('production','conversion') and status = 'posted' and date between $2 and $3`, [c, from, end]))[0]?.n ?? 0;
    e['3(vi)'] = [prod ? `${prod} production entries in the year: check whether section 148 cost records apply to the products` : 'No production entered in the year'];
    const dues = await q(`select l.name, (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id and b.date <= $2),0))::float bal from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'dt'`, [c, end]);
    const old = await q(`select l.name, (l.opening_balance + coalesce((select sum(dr - cr) from book_line b where b.ledger_id = l.id and b.date <= $2),0))::float bal from ledger l join account_group g on g.id = l.group_id where l.company_id = $1 and g.code = 'dt'`, [c, addDays(end, -183)]);
    const owing = dues.filter((x: any) => x.bal < -0.5); e['3(vii)'] = owing.length ? owing.map((x: any) => { const o = old.find((y: any) => y.name === x.name); const six = o && o.bal < -0.5 ? Math.min(-o.bal, -x.bal) : 0;
      return `${x.name}: ₹${r2(-x.bal).toLocaleString('en-IN')} payable${six ? `, of which up to ₹${r2(six).toLocaleString('en-IN')} was already payable six months ago` : ''}`; }) : ['No duties or taxes payable in the books at the date'];
    try { const loans = await get(req, `/api/treasury/loans?on=${end}`); e['3(ix)'] = loans.length ? loans.map((l: any) => `${l.lender} ${l.label}: outstanding ₹${(l.outstanding ?? 0).toLocaleString('en-IN')}${l.as_per_schedule != null && l.outstanding > l.as_per_schedule + 1 ? ` (₹${r2(l.outstanding - l.as_per_schedule).toLocaleString('en-IN')} more than the schedule: check for default)` : ''}`) : ['No borrowings in Treasury']; } catch { e['3(ix)'] = ['Borrowings not available']; }
    const tested = (await q(`select count(*)::int n, count(*) filter (where result <> 'effective')::int bad from control_test where company_id = $1 and tested_on between $2 and $3`, [c, from, end]))[0];
    const aq = (await q(`select count(*)::int n, count(*) filter (where status <> 'closed')::int open from audit_query where company_id = $1 and raised_on between $2 and $3`, [c, from, end]))[0];
    e['3(xiv)'] = [`${tested?.n ?? 0} control tests in the year, ${tested?.bad ?? 0} deficient`, `${aq?.n ?? 0} audit queries raised, ${aq?.open ?? 0} still open`];
    try { const pl = await get(req, `/api/reports/profit-loss?from=${from}&to=${end}`); const dep2 = pl.heads?.find((x: any) => x.key === 'dep')?.amount ?? 0; const cash = r2((pl.profit ?? 0) + dep2);
      e['3(xvii)'] = [`Profit before tax ₹${(pl.profit ?? 0).toLocaleString('en-IN')}; add back depreciation ₹${dep2.toLocaleString('en-IN')}: ${cash < 0 ? `cash loss of ₹${(-cash).toLocaleString('en-IN')}` : 'no cash loss'}`,
        pl.previous ? `Previous year profit before tax ₹${(pl.previous.profit ?? 0).toLocaleString('en-IN')}` : 'Previous year not in the books']; } catch { e['3(xvii)'] = ['Profit and loss not available']; }
    return e;
  };
  app.get('/api/audit/caro', h(async (req) => { const c = companyOf(req); const fy = validFy(req.query?.fy) ? req.query.fy : fyOf(todayIst());
    const saved = new Map((await db.query(`select clause, status, remark, reviewed_by, to_char(reviewed_on,'YYYY-MM-DD') reviewed_on from caro_item where company_id = $1 and fy = $2`, [c, fy])).rows.map((r: any) => [r.clause, r]));
    const ev = await evidence(req, c, fy);
    const rows = CARO.map(([clause, subject, ask]) => ({ clause, subject, ask, evidence: ev[clause] ?? [], status: saved.get(clause)?.status ?? 'open', remark: saved.get(clause)?.remark ?? '', reviewed_by: saved.get(clause)?.reviewed_by ?? null, reviewed_on: saved.get(clause)?.reviewed_on ?? null }));
    return { fy, rows, done: rows.filter(r => r.status !== 'open').length, qualified: rows.filter(r => r.status === 'qualified').length }; }));
  app.put('/api/audit/caro/:clause', h(async (req) => { mustAudit(req); const c = companyOf(req); const b: any = req.body || {}; const clause = req.params.clause;
    if (!CARO.some(x => x[0] === clause)) throw new Bad('No CARO clause like that', 404); if (b.fy != null && !validFy(b.fy)) throw new Bad('Give the year like 2026-27'); const fy = b.fy ?? fyOf(todayIst());
    const status = ['open', 'ok', 'qualified', 'na'].includes(b.status) ? b.status : null; if (!status) throw new Bad('Choose the status');
    if (['qualified', 'na'].includes(status) && !str(b.remark)) throw new Bad(status === 'na' ? 'Say why the clause does not apply' : 'Give the qualification or remark to report');
    await db.query(`insert into caro_item (company_id, fy, clause, status, remark, reviewed_by, reviewed_on) values ($1,$2,$3,$4,$5,$6,$7) on conflict (company_id, fy, clause) do update set status = excluded.status, remark = excluded.remark, reviewed_by = excluded.reviewed_by, reviewed_on = excluded.reviewed_on`,
      [c, fy, clause, status, str(b.remark) || null, who(req), todayIst()]);
    await audit(db, req, 'caro_item', `${fy} ${clause}`, 'update', null, { status }); return { ok: true }; }));

  // ---------- IA-03 duties check ----------
  app.get('/api/audit/duties', h(async (req) => { const c = companyOf(req); const q: any = req.query || {}; const to = isDate(q.to) ? q.to : todayIst(); const from = isDate(q.from) ? q.from : addDays(to, -89);
    const users = (await db.query(`select u.id, u.name, u.email, r.code role from user_company uc join app_user u on u.id = uc.user_id join role r on r.id = uc.role_id where uc.company_id = $1 and u.status = 'active' order by u.name`, [c])).rows;
    const byRole = users.map((u: any) => ({ ...u, conflicts: CONFLICTS.filter(([a, b]) => (POWERS[u.role] ?? []).includes(a) && (POWERS[u.role] ?? []).includes(b)).map(x => x[2]) }));
    const events: any[] = [];
    for (const r of (await db.query(`select d.number, to_char(d.date,'YYYY-MM-DD') date, u.name from trade_doc d join app_user u on u.id = d.created_by where d.company_id = $1 and d.kind = 'purchase_order' and d.approved_by = d.created_by and d.approval = 'approved' and d.date between $2 and $3`, [c, from, to]).catch(() => ({ rows: [] }))).rows)
      events.push({ kind: 'Approved own purchase order', user: r.name, date: r.date, ref: r.number });
    for (const r of (await db.query(`select distinct u.name, l.name party, v.number, to_char(v.date,'YYYY-MM-DD') date from audit_log a join ledger l on l.id::text = a.entity_id join app_user u on u.id = a.user_id
        join voucher v on v.created_by = a.user_id and v.company_id = $1 join voucher_type vt on vt.id = v.voucher_type_id and vt.base_type = 'payment' join voucher_line vl on vl.voucher_id = v.id and vl.ledger_id = l.id
        where a.company_id = $1 and a.entity = 'ledger' and a.action = 'insert' and v.status = 'posted' and v.date between $2 and $3`, [c, from, to]).catch(() => ({ rows: [] }))).rows)
      events.push({ kind: 'Paid a party they created', user: r.name, date: r.date, ref: `${r.number} to ${r.party}` });
    for (const r of (await db.query(`select u.name, v.number, to_char(a.at at time zone 'Asia/Kolkata','YYYY-MM-DD') date from audit_log a join voucher v on v.id::text = a.entity_id join app_user u on u.id = a.user_id
        where a.company_id = $1 and a.entity = 'voucher' and a.action = 'update' and a.user_id = v.created_by and (a.at at time zone 'Asia/Kolkata')::date between $2 and $3 order by a.at desc limit 200`, [c, from, to]).catch(() => ({ rows: [] }))).rows)
      events.push({ kind: 'Changed own entry after saving', user: r.name, date: r.date, ref: r.number });
    return { from, to, users: byRole, events, conflicts: CONFLICTS.map(([a, b, t]) => ({ a, b, text: t })) }; }));

  // ---------- IA-03 audit queries ----------
  const queries = async (c: string) => (await db.query(`select id, number, to_char(raised_on,'YYYY-MM-DD') raised_on, raised_by, area, ref, query, priority, assigned_to, to_char(due_on,'YYYY-MM-DD') due_on, status, answer, answered_by,
      to_char(answered_on,'YYYY-MM-DD') answered_on, to_char(closed_on,'YYYY-MM-DD') closed_on from audit_query where company_id = $1 order by (status = 'closed'), raised_on desc, number desc`, [c])).rows
    .map((r: any) => ({ ...r, overdue: r.status !== 'closed' && r.due_on && r.due_on < todayIst() }));
  const qOf = async (c: string, id: string) => { const r = (await queries(c)).find((x: any) => x.id === id); if (!r) throw new Bad('No query like that', 404); return r; };
  app.get('/api/audit/queries', h(async (req) => queries(companyOf(req))));
  app.post('/api/audit/queries', h(async (req) => { mustAudit(req); const c = companyOf(req); const b: any = req.body || {};
    const area = str(b.area), query = str(b.query); if (!area || !query) throw new Bad('Give the area and the query');
    if (b.due_on && !isDate(b.due_on)) throw new Bad('Give the reply-by date as YYYY-MM-DD'); if (b.due_on && b.due_on < todayIst()) throw new Bad('The reply-by date cannot be before today');
    let id = '', number = ''; for (let k = 0; !id && k < 4; k++) { number = 'AQ/' + String(+(await db.query(`select coalesce(max(substring(number from '([0-9]+)$')::int),0) n from audit_query where company_id = $1`, [c])).rows[0].n + 1).padStart(4, '0');
      id = (await db.query(`insert into audit_query (company_id, number, raised_on, raised_by, area, ref, query, priority, assigned_to, due_on) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
        [c, number, todayIst(), who(req), area, str(b.ref) || null, query, ['low', 'normal', 'high'].includes(b.priority) ? b.priority : 'normal', str(b.assigned_to) || null, b.due_on || null]).catch(e => { if (e.code === '23505') return { rows: [{ id: '' }] }; throw e; })).rows[0].id; }
    await audit(db, req, 'audit_query', id, 'insert', null, { number, area }); return { id, number }; }));
  app.post('/api/audit/queries/:id/answer', h(async (req) => { mustEdit(req); const c = companyOf(req); const q = await qOf(c, req.params.id); const a = str(req.body?.answer);
    if (q.status === 'closed') throw new Bad('This query is closed'); if (!a) throw new Bad('Write the answer');
    await db.query(`update audit_query set status = 'answered', answer = $2, answered_by = $3, answered_on = $4 where id = $1`, [q.id, a, who(req), todayIst()]); await audit(db, req, 'audit_query', q.id, 'update', { status: q.status }, { status: 'answered' }); return { ok: true }; }));
  // The reviewer closes an answered query, or sends it back open with a further question.
  app.post('/api/audit/queries/:id/close', h(async (req) => { mustAudit(req); const c = companyOf(req); const q = await qOf(c, req.params.id);
    if (q.status === 'closed') throw new Bad('Already closed'); if (q.status !== 'answered' && !str(req.body?.note)) throw new Bad('The query has no answer yet: give a note to close it anyway');
    await db.query(`update audit_query set status = 'closed', closed_on = $2, answer = coalesce(answer, $3) where id = $1`, [q.id, todayIst(), str(req.body?.note) || null]); await audit(db, req, 'audit_query', q.id, 'update', { status: q.status }, { status: 'closed' }); return { ok: true }; }));
  app.post('/api/audit/queries/:id/reopen', h(async (req) => { mustAudit(req); const c = companyOf(req); const q = await qOf(c, req.params.id); const more = str(req.body?.query); if (!more) throw new Bad('Give the further question');
    if (q.status === 'open') throw new Bad('The query is already open');
    await db.query(`update audit_query set status = 'open', query = query || E'\n\nFurther: ' || $2, closed_on = null where id = $1`, [q.id, more]); await audit(db, req, 'audit_query', q.id, 'update', { status: q.status }, { status: 'open' }); return { ok: true }; }));
  app.get('/api/audit/summary', h(async (req) => { const c = companyOf(req); const qs = await queries(c);
    const t = (await db.query(`select count(*)::int n from risk_control k where k.company_id = $1 and k.active and not exists (select 1 from control_test t where t.control_id = k.id and t.tested_on > current_date - 365)`, [c])).rows[0].n;
    return { queries_open: qs.filter((q: any) => q.status !== 'closed').length, queries_overdue: qs.filter((q: any) => q.overdue).length, controls_untested: t }; }));
}
