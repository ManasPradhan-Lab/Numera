// PY01 Run Payroll, SST1 Salary Structures, PHD1 Pay Heads, PSL1 Payslips (HR-02).
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { WaButton } from '../lib/wa';
import { csv, download, plain } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { PY01: 'Run Payroll', SST1: 'Salary Structures', PHD1: 'Pay Heads', PSL1: 'Payslips', STA1: 'PF, ESI and PT', TAX1: 'Income Tax', F130: 'Form 130', F138: 'Form 138', LN01: 'Loans and Advances', GRT1: 'Gratuity' };
const CALC: Record<string, string> = { fixed: 'Fixed ₹ a month', pct_basic: '% of Basic + DA', pct_gross: '% of fixed earnings', ot: 'Overtime (× hourly rate)' };
const ST: Record<string, [string, string]> = { draft: ['Draft', 'warn'], posted: ['Posted', 'ok'], cancelled: ['Cancelled', 'mute'] };
const rs = (n: number) => (n ?? 0).toLocaleString('en-IN');
const today = () => new Date().toLocaleDateString('en-CA');
const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('en-CA').slice(0, 7); };
const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mname = (ym: string) => `${MN[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;

export function PayrollScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'PY01';
  const [slip, setSlip] = useState<string | null>(null);
  return <div>
    <div className="path no-print">HRMS › {['STA1', 'TAX1', 'F130', 'F138'].includes(t) ? 'Statutory' : 'Payroll'} › <b>{slip ? 'Payslip' : TABS[t]}</b></div>
    {slip ? <Payslip id={slip} close={() => setSlip(null)} toast={c.toast} /> : <>
      {t === 'PY01' && <Run {...c} open={setSlip} />}{t === 'SST1' && <Structures {...c} />}{t === 'PHD1' && <PayHeads {...c} />}{t === 'PSL1' && <Payslips {...c} open={setSlip} />}{t === 'STA1' && <Statutory {...c} />}{t === 'TAX1' && <IncomeTax {...c} />}{t === 'F130' && <Form130 {...c} />}{t === 'F138' && <Form138 {...c} />}{t === 'LN01' && <Loans {...c} />}{t === 'GRT1' && <Gratuity {...c} />}</>}
  </div>;
}
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd no-print"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;

function Run({ go, toast, open }: Ctx & { open: (id: string) => void }) {
  const [month, setMonth] = useState(lastMonth());
  const { data: runs, reload: reloadRuns } = useLoad<any[]>('/api/payroll/runs');
  const live = runs?.find(r => r.month === month && r.status !== 'cancelled');
  const { data: run, reload } = useLoad<any>(live ? `/api/payroll/runs/${live.id}` : null);
  const { data: pre } = useLoad<any>(!live ? `/api/payroll/preview?month=${month}` : null);
  const { data: leds } = useLoad<any[]>('/api/ledgers');
  const [adj, setAdj] = useState<{ emp: any; list: any[] } | null>(null); const [msg, setMsg] = useState(''); const [bank, setBank] = useState(''); const [payOn, setPayOn] = useState(today());
  const both = () => { reloadRuns(); reload(); };
  const doit = async (fn: () => Promise<any>, done?: string) => { setMsg(''); try { await fn(); if (done) toast(done); both(); } catch (e: any) { setMsg(e.message); } };
  const workOut = () => doit(() => send('POST', '/api/payroll/runs', { month }), `Salary for ${mname(month)} worked out`);
  const post = (allow = false) => doit(() => send('POST', `/api/payroll/runs/${run.id}/post`, { allow_unmarked: allow }), 'Salary journal posted');
  const [panel, setPanel] = useState<'' | 'advice' | 'mail'>('');
  useEffect(() => setPanel(''), [run?.id]);
  const pay = () => doit(() => send('POST', `/api/payroll/runs/${run.id}/pay`, { bank_ledger_id: bank, date: payOn }), 'Salary payment entered');
  const cancel = () => { const reason = run.status === 'posted' ? window.prompt('Reason for cancelling this payroll') : 'draft'; if (reason) doit(() => send('POST', `/api/payroll/runs/${run.id}/cancel`, { reason }), 'Payroll cancelled'); };
  const saveAdj = () => adj && doit(async () => { await send('PUT', `/api/payroll/runs/${run.id}/adjust/${adj.emp.employee_id}`, { adjust: adj.list }); setAdj(null); });
  const slips = run?.slips ?? pre?.slips ?? [];
  const tot = { gross: slips.reduce((a: number, s: any) => a + s.gross, 0), ded: slips.reduce((a: number, s: any) => a + s.deductions, 0), net: slips.reduce((a: number, s: any) => a + s.net, 0) };
  const exp = () => csv('Salary register ' + month, [['Code', 'Name', 'Paid days', 'LOP', 'OT h', 'Gross', 'Deductions', 'Net'], ...slips.map((s: any) => [s.code, s.name, s.paid_days, s.lop_days, s.ot_hours, s.gross, s.deductions, s.net])]);
  const banks = (leds ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code));
  return <>
    <div className="ph"><div><h1>Run Payroll</h1><p>Pick the month and press Work Out: pay comes from each person's salary structure, cut for loss of pay and with overtime from the attendance sheet. Add a bonus or an advance recovery for the month, then Post (salary journal) and Pay (one payment from the bank). PF, ESI, professional tax and labour welfare fund are worked out on each payslip; their statements and challans are in PF, ESI and PT.</p></div>
      <div className="tools rp-bar"><input className="in" type="month" value={month} onChange={e => { setMonth(e.target.value); setMsg(''); setAdj(null); }} /><button className="btn" onClick={exp} disabled={!slips.length}>Export</button>
        {(!run || run.status === 'draft') && <button className="btn p" onClick={workOut}>{run ? 'Work Out Again' : 'Work Out'}</button>}</div></div>
    <Tabs t="PY01" go={go} />
    {msg && <div className="cd"><ul className="errs"><li>{msg}</li></ul>{/not marked/.test(msg) && run?.status === 'draft' && <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('AT01')}>Open Attendance</button><button className="btn p" onClick={() => post(true)}>Post Anyway</button></div>}</div>}
    <div className="rp-cards"><div className="cd"><span>{run ? <span className={'pill ' + ST[run.status][1]}>{ST[run.status][0]}</span> : 'Not worked out yet'}</span><b>{mname(month)}</b></div>
      <div className="cd"><span>Employees</span><b>{slips.length}</b></div><div className="cd"><span>Gross</span><b>₹{rs(tot.gross)}</b></div><div className="cd"><span>Net pay</span><b>₹{rs(tot.net)}</b></div></div>
    {pre?.missing?.length > 0 && <div className="cd note">No salary structure yet for {pre.missing.map((m: any) => m.name).join(', ')}. <button className="btn t" onClick={() => go('SST1')}>Add in Salary Structures</button></div>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th className="num">Paid Days</th><th className="num">LOP</th><th className="num">OT h</th><th className="num">Gross</th><th className="num">Deductions</th><th className="num">Net Pay</th><th></th></tr></thead>
      <tbody>{slips.length ? slips.map((s: any) => <tr key={s.employee_id}><td><b>{s.name}</b><small>{s.code}{s.adjust?.length ? ' · ' + s.adjust.map((a: any) => a.name || a.code).join(', ') : ''}</small></td><td className="num">{s.paid_days}/{s.month_days}</td><td className="num">{s.lop_days || ''}</td><td className="num">{s.ot_hours || ''}</td>
        <td className="num">{rs(s.gross)}</td><td className="num">{s.deductions ? rs(s.deductions) : ''}</td><td className="num"><b>{rs(s.net)}</b></td>
        <td className="row-act">{run?.status === 'draft' && <button className="btn t" onClick={() => setAdj({ emp: s, list: s.adjust?.length ? s.adjust : [{ name: '', kind: 'earning', amount: '' }] })}>This Month</button>}{s.id && run?.status === 'posted' && <button className="btn t" onClick={() => open(s.id)}>Payslip</button>}</td></tr>)
        : <tr><td colSpan={8} className="empty">{pre || run ? 'Nobody to pay for this month.' : 'Loading…'}</td></tr>}</tbody>
      {slips.length > 0 && <tfoot><tr><td>Total</td><td /><td /><td /><td className="num">{rs(tot.gross)}</td><td className="num">{rs(tot.ded)}</td><td className="num"><b>{rs(tot.net)}</b></td><td /></tr></tfoot>}</table></div>
      {run && <div className="foot">{run.voucher && <span className="note">Journal {run.voucher}{run.pay_voucher ? ` · paid ${run.pay_voucher}` : ''}</span>}<span className="r"></span>
        {run.status !== 'cancelled' && <button className="btn" onClick={cancel}>{run.status === 'draft' ? 'Discard Draft' : 'Cancel Payroll'}</button>}
        {run.status === 'draft' && <button className="btn p" onClick={() => post(false)}>Post Salary</button>}
        {run.status === 'posted' && <><button className="btn" onClick={() => setPanel('advice')} title="Letter and CSV for the bank to credit each employee">Bank Advice</button><button className="btn" onClick={() => setPanel('mail')}>Email Payslips</button></>}
        {run.status === 'posted' && !run.pay_voucher && <><select className="in" value={bank} onChange={e => setBank(e.target.value)}><option value="">Pay from…</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          <DateInput className="in" value={payOn} onChange={e => setPayOn(e.target.value)} /><button className="btn p" onClick={pay} disabled={!bank}>Pay Salary</button></>}</div>}
      {run && panel === 'advice' && <BankAdvice runId={run.id} toast={toast} onClose={() => setPanel('')} />}
      {run && panel === 'mail' && <PayslipMail runId={run.id} toast={toast} onClose={() => setPanel('')} />}</div></div>
      {adj && <div className="col view"><div className="cd"><h2 data-sn="1">{adj.emp.name}: this month only</h2><p className="note">Bonus, arrears, incentive, advance recovery, fines: for {mname(month)} only.</p>
        {adj.list.map((a, i) => <div key={i} className="fg"><label className="fld"><span>What</span><input className="in" value={a.name ?? ''} onChange={e => setAdj({ ...adj, list: adj.list.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })} /></label>
          <label className="fld"><span>Type</span><select className="in" value={a.kind} onChange={e => setAdj({ ...adj, list: adj.list.map((x, j) => j === i ? { ...x, kind: e.target.value } : x) })}><option value="earning">Add to pay</option><option value="deduction">Deduct</option></select></label>
          <label className="fld"><span>Amount ₹</span><input className="in num" inputMode="numeric" value={a.amount} onChange={e => setAdj({ ...adj, list: adj.list.map((x, j) => j === i ? { ...x, amount: e.target.value } : x) })} /></label></div>)}
        <div className="foot"><button className="btn t" onClick={() => setAdj({ ...adj, list: [...adj.list, { name: '', kind: 'earning', amount: '' }] })}>Add Line</button><span className="r"></span><button className="btn" onClick={() => setAdj(null)}>Close</button><button className="btn p" onClick={saveAdj}>Save</button></div></div></div>}</div>
    {runs && runs.length > 0 && <div className="cd"><h2 data-sn="2">Earlier Runs</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th>Status</th><th className="num">Employees</th><th className="num">Net Pay</th><th>Journal</th><th>Paid</th></tr></thead>
      <tbody>{runs.map(r => <tr key={r.id} className="click" onClick={() => setMonth(r.month)}><td>{mname(r.month)}</td><td><span className={'pill ' + ST[r.status][1]}>{ST[r.status][0]}</span></td><td className="num">{r.totals?.employees}</td><td className="num">{rs(r.totals?.net)}</td><td>{r.voucher ?? ''}</td><td>{r.pay_voucher ?? ''}</td></tr>)}</tbody></table></div></div>}
  </>;
}

function Structures({ go, toast }: Ctx) {
  const { data: d, err, reload } = useLoad<any>('/api/payroll/structures');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const comps = (d?.components ?? []).filter((x: any) => x.is_active);
  const edit = async (r: any) => { setMsg(''); const hist = await send('GET', '/api/payroll/structure/' + r.id); const cur = hist[0];
    setF({ emp: r, hist, from_date: cur ? today().slice(0, 8) + '01' : today(), vals: Object.fromEntries((cur?.lines ?? []).map((l: any) => [l.code, l.value])), note: '' }); };
  const save = async () => { setMsg(''); try { await send('PUT', '/api/payroll/structure/' + f.emp.id, { from_date: f.from_date, note: f.note, lines: Object.entries(f.vals).map(([code, value]) => ({ code, value })) }); toast(`Salary for ${f.emp.name} saved from ${ddmmyyyy(f.from_date)}`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <div className="ph"><div><h1>Salary Structures</h1><p>Each person's monthly pay by head. A raise is a new structure from a date; earlier months keep the old one. Percent heads (like HRA) work out from Basic + DA.</p></div><div className="tools rp-bar"><button className="btn" onClick={() => go('EM01')}>Employees</button></div></div>
    <Tabs t="SST1" go={go} />
    {err && <div className="cd empty">{err}</div>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>From</th>{comps.filter((x: any) => x.kind === 'earning').map((x: any) => <th key={x.code} className="num">{x.code}</th>)}<th className="num">Monthly Gross</th></tr></thead>
      <tbody>{d?.rows.length ? d.rows.map((r: any) => { const v = Object.fromEntries((r.lines ?? []).map((l: any) => [l.code, l.value]));
        return <tr key={r.id} className="click" onClick={() => edit(r)}><td><b>{r.name}</b><small>{r.code}</small></td><td>{r.from_date ? ddmmyyyy(r.from_date) : <span className="pill warn">Not set</span>}</td>
          {comps.filter((x: any) => x.kind === 'earning').map((x: any) => <td key={x.code} className="num">{v[x.code] != null ? (x.calc === 'fixed' ? rs(v[x.code]) : x.calc === 'ot' ? v[x.code] + '×' : v[x.code] + '%') : ''}</td>)}<td className="num"><b>{r.monthly_gross ? rs(r.monthly_gross) : ''}</b></td></tr>; })
        : <tr><td colSpan={9} className="empty">{d ? 'No employees in service. Add them in Employees.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.emp.name}</h2><div className="fg">
        <label className="fld"><span>Starts From</span><DateInput className="in" value={f.from_date} onChange={e => setF({ ...f, from_date: e.target.value })} /></label>
        {comps.map((x: any) => <label key={x.code} className="fld"><span>{x.name} ({x.calc === 'fixed' ? '₹ a month' : x.calc === 'ot' ? '× hourly rate' : '%'})</span>
          <input className="in num" inputMode="decimal" value={f.vals[x.code] ?? ''} onChange={e => setF({ ...f, vals: { ...f.vals, [x.code]: e.target.value } })} /></label>)}
        <label className="fld"><span>Note (e.g. annual raise)</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        {f.hist.length > 0 && <p className="note">Earlier: {f.hist.map((h: any) => `from ${ddmmyyyy(h.from_date)}${h.note ? ' (' + h.note + ')' : ''}`).join(' · ')}</p>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

function PayHeads({ go, toast }: Ctx) {
  const { data: rows, reload } = useLoad<any[]>('/api/payroll/components');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send('PUT', '/api/payroll/components/' + f.code, f); toast(`${f.name} saved`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const chk = (k: string, label: string) => <label><input type="checkbox" checked={!!f[k]} onChange={e => setF({ ...f, [k]: e.target.checked })} />{label}</label>;
  return <>
    <div className="ph"><div><h1>Pay Heads</h1><p>The earnings and deductions on a payslip. Mark which count as PF wages and ESI wages, which are cut for loss of pay, and which are taxable. PF, ESI, professional tax and TDS are worked out by the law, not set here.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={() => { setMsg(''); setF({ code: '', name: '', kind: 'earning', calc: 'fixed', prorate: true, taxable: true, pf_wage: false, esi_wage: true, sort: 50, is_active: true, isNew: true }); }}>New Pay Head</button></div></div>
    <Tabs t="PHD1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Name</th><th>Type</th><th>Worked Out As</th><th>Cut for LOP</th><th>PF Wage</th><th>ESI Wage</th><th>Taxable</th></tr></thead>
      <tbody>{(rows ?? []).map(x => <tr key={x.code} className={'click' + (x.is_active ? '' : ' mute')} onClick={() => { setMsg(''); setF(x); }}><td>{x.code}</td><td>{x.name}</td><td>{x.kind === 'earning' ? 'Earning' : 'Deduction'}</td><td>{CALC[x.calc]}</td>
        <td>{x.prorate ? 'Yes' : ''}</td><td>{x.pf_wage ? 'Yes' : ''}</td><td>{x.esi_wage ? 'Yes' : ''}</td><td>{x.taxable ? 'Yes' : ''}</td></tr>)}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.isNew ? 'New Pay Head' : f.name}</h2><div className="fg">
        <label className="fld"><span>Code</span><input className="in" value={f.code} disabled={!f.isNew} onChange={e => setF({ ...f, code: e.target.value.toUpperCase() })} /></label>
        <label className="fld"><span>Name</span><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Type</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value, calc: e.target.value === 'deduction' ? 'fixed' : f.calc })}><option value="earning">Earning</option><option value="deduction">Deduction</option></select></label>
        <label className="fld"><span>Worked Out As</span><select className="in" value={f.calc} disabled={f.kind === 'deduction'} onChange={e => setF({ ...f, calc: e.target.value })}>{Object.entries(CALC).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Rules</span><div className="hr-dow">{chk('prorate', 'Cut for loss of pay')}{chk('pf_wage', 'PF wage')}{chk('esi_wage', 'ESI wage')}{chk('taxable', 'Taxable')}{chk('is_active', 'In use')}</div></label>
      </div>{msg && <ul className="errs"><li>{msg}</li></ul>}<div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

function Payslips({ go, open, toast }: Ctx & { open: (id: string) => void }) {
  const [month, setMonth] = useState(''); const { data: rows } = useLoad<any[]>(`/api/payroll/payslips${month ? '?month=' + month : ''}`);
  return <>
    <div className="ph"><div><h1>Payslips</h1><p>Payslips of posted payroll. Open one to print it or save it as PDF for the employee.</p></div>
      <div className="tools rp-bar"><input className="in" type="month" value={month} onChange={e => setMonth(e.target.value)} />{month && rows?.length ? <WaButton kind="payslips" id="" body={{ month }} toast={toast} label="Send Month on WhatsApp" /> : null}</div></div>
    <Tabs t="PSL1" go={go} />
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Month</th><th>Employee</th><th className="num">Paid Days</th><th className="num">Gross</th><th className="num">Deductions</th><th className="num">Net Pay</th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id} className="click" onClick={() => open(r.id)}><td>{mname(r.month)}</td><td><b>{r.name}</b><small>{r.code}</small></td><td className="num">{r.paid_days}</td><td className="num">{rs(r.gross)}</td><td className="num">{r.deductions ? rs(r.deductions) : ''}</td><td className="num"><b>{rs(r.net)}</b></td></tr>)
        : <tr><td colSpan={6} className="empty">{rows ? 'No payslips yet. Post a payroll in Run Payroll.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
  </>;
}

function Payslip({ id, close, toast }: { id: string; close: () => void; toast: (m: string) => void }) {
  const { data: s, err } = useLoad<any>('/api/payroll/payslips/' + id);
  if (err) return <div className="cd empty">{err}</div>; if (!s) return <div className="cd empty">Loading…</div>;
  const earn = s.lines.filter((l: any) => l.kind === 'earning'), ded = s.lines.filter((l: any) => l.kind === 'deduction'), er = s.lines.filter((l: any) => l.kind === 'employer'); const n = Math.max(earn.length, ded.length);
  return <>
    <div className="foot no-print"><span className="r"></span><button className="btn" onClick={close}>Back</button><WaButton kind="payslip" id={id} toast={toast} /><button className="btn p" onClick={() => window.print()}>Print / Save PDF</button></div>
    <div className="cd inv ps"><div className="ps-h"><b>{s.company}</b><span>Payslip for {s.month_name}</span></div>
      <dl className="kv ps-kv"><dt>Employee</dt><dd>{s.name} ({s.code})</dd><dt>Department</dt><dd>{[s.department, s.designation].filter(Boolean).join(' · ') || '—'}</dd><dt>Joined</dt><dd>{ddmmyyyy(s.doj)}</dd>
        <dt>PAN</dt><dd>{s.pan || '—'}</dd><dt>UAN</dt><dd>{s.uan || '—'}</dd><dt>ESIC No</dt><dd>{s.esic_no || '—'}</dd>
        <dt>Days in Month</dt><dd>{s.month_days}</dd><dt>Paid Days</dt><dd>{s.paid_days}</dd><dt>Loss of Pay</dt><dd>{s.lop_days || 0}</dd>{s.bank && <><dt>Bank A/c</dt><dd>{s.bank.acno} {s.bank.ifsc ?? ''}</dd></>}</dl>
      <table className="rp ps-t"><thead><tr><th>Earnings</th><th className="num">Full Month</th><th className="num">This Month</th><th>Deductions</th><th className="num">Amount</th></tr></thead>
        <tbody>{Array.from({ length: n }, (_, i) => <tr key={i}><td>{earn[i]?.name ?? ''}</td><td className="num">{earn[i] ? rs(earn[i].full) : ''}</td><td className="num">{earn[i] ? rs(earn[i].amount) : ''}</td><td>{ded[i]?.name ?? ''}</td><td className="num">{ded[i] ? rs(ded[i].amount) : ''}</td></tr>)}</tbody>
        <tfoot><tr><td>Gross Pay</td><td /><td className="num">{rs(s.gross)}</td><td>Total Deductions</td><td className="num">{rs(s.deductions)}</td></tr></tfoot></table>
      <div className="ps-net"><span>Net Pay</span><b>₹{rs(s.net)}</b></div>
      {s.net_words && <p className="ps-words">{s.net_words}</p>}
      {er.length > 0 && <p className="note">Paid by the employer on top of pay: {er.map((l: any) => `${l.name.replace('Employer: ', '')} ₹${rs(l.amount)}`).join(', ')}.</p>}
      <p className="note">Paid this year (from {mname(s.ytd.from)}): gross ₹{rs(s.ytd.gross)}, net ₹{rs(s.ytd.net)}. This is a computer-made payslip and needs no signature.</p></div>
  </>;
}

const KN: Record<string, string> = { pf: 'Provident Fund', esi: 'ESI', pt: 'Professional Tax', lwf: 'Labour Welfare Fund', tds: 'TDS on Salary' };
function Statutory({ go, toast }: Ctx) {
  const [month, setMonth] = useState(lastMonth()); const { data: d, err, reload } = useLoad<any>(`/api/payroll/statutory?month=${month}`);
  const { data: leds } = useLoad<any[]>('/api/ledgers'); const banks = (leds ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code));
  const [p, setP] = useState<any>(null); const [msg, setMsg] = useState('');
  const pay = async () => { setMsg(''); try { const r = await send('POST', '/api/payroll/statutory/pay', { ...p, month }); toast(`${KN[p.kind]} paid: ${r.voucher}${r.late ? ' (after the due date: interest and damages may apply)' : ''}`); setP(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const ecr = () => { if (!d) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([d.pf.ecr], { type: 'text/plain' })); a.download = `ECR ${month}.txt`; a.click(); URL.revokeObjectURL(a.href); };
  const sheet = (k: string) => { if (!d) return; const m: any = { pf: [['UAN', 'Name', 'Gross', 'EPF wages', 'EPS wages', 'EDLI wages', 'Employee 12%', 'EPS 8.33%', 'Employer EPF', 'NCP days'], ...d.pf.rows.map((r: any) => [r.uan ?? '', r.name, r.gross, r.epf_wage, r.eps_wage, r.edli_wage, r.ee, r.eps, r.er, r.ncp_days])],
    esi: [['IP number', 'Name', 'Days', 'Wages', 'Employee 0.75%', 'Employer 3.25%'], ...d.esi.rows.map((r: any) => [r.ip_no ?? '', r.name, r.days, r.wages, r.ee, r.er])], pt: [['Name', 'State', 'Gross', 'PT'], ...d.pt.rows.map((r: any) => [r.name, r.state ?? '', r.gross, r.pt])], lwf: [['Name', 'Employee', 'Employer'], ...d.lwf.rows.map((r: any) => [r.name, r.ee, r.er])] };
    csv(`${KN[k]} ${month}`, m[k]); };
  return <>
    <div className="ph"><div><h1>PF, ESI and PT</h1><p>Statutory dues from the month's posted salary: the PF ECR file to upload on the EPFO portal, the ESI contribution list, professional tax and labour welfare fund. Pay each challan from the bank here so the payable clears. PF wage ceiling ₹{d ? rs(d.ceiling) : '…'} for this month.</p></div>
      <div className="tools rp-bar"><input className="in" type="month" value={month} onChange={e => setMonth(e.target.value)} /><button className="btn" onClick={ecr} disabled={!d?.pf.rows.length}>PF ECR File</button></div></div>
    <Tabs t="STA1" go={go} />
    {err && <div className="cd empty">{err}</div>}
    {d && <>
      <div className="rp-cards">{Object.entries(d.dues).map(([k, x]: [string, any]) => <div key={k} className="cd"><span>{KN[k]} · due {ddmmyyyy(x.due_date)}</span><b>₹{rs(x.amount)}</b>
        <small>{x.amount ? (x.paid >= x.amount ? <span className="pill ok">Paid {x.vouchers}</span> : <button className="btn t" onClick={() => { setMsg(''); setP({ kind: k, bank_ledger_id: '', date: today(), ref_no: '' }); }}>Pay ₹{rs(x.amount - x.paid)}</button>) : 'Nothing due'}</small></div>)}</div>
      {(d.pf.missing_uan.length > 0 || d.esi.missing_ip.length > 0) && <div className="cd note">{d.pf.missing_uan.length > 0 && `No UAN for ${d.pf.missing_uan.join(', ')}. `}{d.esi.missing_ip.length > 0 && `No ESI IP number for ${d.esi.missing_ip.join(', ')}. `}Add them in Employees before filing.</div>}
      {p && <div className="cd"><h2 data-sn="1">Pay {KN[p.kind]} for {mname(month)}</h2><div className="fg">
        <label className="fld"><span>From</span><select className="in" value={p.bank_ledger_id} onChange={e => setP({ ...p, bank_ledger_id: e.target.value })}><option value="">Choose…</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Paid On</span><DateInput className="in" value={p.date} onChange={e => setP({ ...p, date: e.target.value })} /></label>
        <label className="fld"><span>Challan / TRRN No</span><input className="in" value={p.ref_no} onChange={e => setP({ ...p, ref_no: e.target.value })} /></label></div>
        {msg && <ul className="errs"><li>{msg}</li></ul>}<div className="foot"><span className="r"></span><button className="btn" onClick={() => setP(null)}>Close</button><button className="btn p" onClick={pay} disabled={!p.bank_ledger_id}>Pay</button></div></div>}
      <div className="cd"><h2 data-sn="2">Provident Fund<button className="btn t" onClick={() => sheet('pf')} disabled={!d.pf.rows.length}>Export</button></h2><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>UAN</th><th className="num">Gross</th><th className="num">EPF Wages</th><th className="num">EPS Wages</th><th className="num">Employee 12%</th><th className="num">EPS 8.33%</th><th className="num">Employer EPF</th><th className="num">NCP Days</th></tr></thead>
        <tbody>{d.pf.rows.length ? d.pf.rows.map((r: any) => <tr key={r.employee_id}><td>{r.name}</td><td>{r.uan ?? ''}</td><td className="num">{rs(r.gross)}</td><td className="num">{rs(r.epf_wage)}</td><td className="num">{rs(r.eps_wage)}</td><td className="num">{rs(r.ee)}</td><td className="num">{rs(r.eps)}</td><td className="num">{rs(r.er)}</td><td className="num">{r.ncp_days || ''}</td></tr>)
          : <tr><td colSpan={9} className="empty">No PF for this month (post the salary first).</td></tr>}</tbody>
        {d.pf.rows.length > 0 && <tfoot><tr><td colSpan={5}>EDLI ₹{rs(d.pf.totals.edli)} · admin ₹{rs(d.pf.totals.admin + d.pf.totals.admin_min_topup)}{d.pf.totals.admin_min_topup ? ' (minimum ₹500)' : ''}</td><td className="num">{rs(d.pf.totals.ee)}</td><td className="num">{rs(d.pf.totals.eps)}</td><td className="num">{rs(d.pf.totals.er)}</td><td /></tr></tfoot>}</table></div></div>
      <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="3">ESI<button className="btn t" onClick={() => sheet('esi')} disabled={!d.esi.rows.length}>Export</button></h2><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>IP No</th><th className="num">Days</th><th className="num">Wages</th><th className="num">Employee</th><th className="num">Employer</th></tr></thead>
        <tbody>{d.esi.rows.length ? d.esi.rows.map((r: any) => <tr key={r.employee_id}><td>{r.name}</td><td>{r.ip_no ?? ''}</td><td className="num">{r.days}</td><td className="num">{rs(r.wages)}</td><td className="num">{rs(r.ee)}</td><td className="num">{rs(r.er)}</td></tr>) : <tr><td colSpan={6} className="empty">Nobody under ESI this month.</td></tr>}</tbody></table></div></div></div>
        <div className="col view"><div className="cd"><h2 data-sn="4">Professional Tax and LWF<button className="btn t" onClick={() => sheet('pt')} disabled={!d.pt.rows.length}>Export PT</button></h2><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th className="num">Gross</th><th className="num">PT</th><th className="num">LWF</th></tr></thead>
          <tbody>{d.pt.rows.length || d.lwf.rows.length ? [...new Set([...d.pt.rows, ...d.lwf.rows].map((r: any) => r.employee_id))].map(id => { const a = d.pt.rows.find((r: any) => r.employee_id === id), b = d.lwf.rows.find((r: any) => r.employee_id === id);
            return <tr key={id as string}><td>{(a ?? b).name}</td><td className="num">{a ? rs(a.gross) : ''}</td><td className="num">{a ? rs(a.pt) : ''}</td><td className="num">{b ? `${rs(b.ee)} + ${rs(b.er)}` : ''}</td></tr>; }) : <tr><td colSpan={4} className="empty">No professional tax or LWF this month.</td></tr>}</tbody></table></div></div></div></div>
    </>}
  </>;
}

const fyNow = () => { const d = new Date(); return String(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1); };
const DECL: [string, string][] = [['rent_month', 'Rent paid a month'], ['sec80c', '80C (LIC, PPF, ELSS, tuition…; PF is added)'], ['sec80d', '80D health insurance'], ['sec80ccd1b', '80CCD(1B) own NPS'], ['home_loan_interest', 'Home loan interest (own house)'],
  ['other_income', 'Other income (interest etc.)'], ['prev_income', 'Salary from earlier employer this year'], ['prev_tds', 'TDS by earlier employer'], ['prev_pt', 'Professional tax at earlier employer']];
function IncomeTax({ go, toast }: Ctx) {
  const [month, setMonth] = useState(lastMonth()); const { data: d, err, reload } = useLoad<any>(`/api/payroll/tax?month=${month}`);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { await send('PUT', '/api/payroll/tax/' + f.id, { month, regime: f.regime, items: f.items }); toast(`Declaration saved for ${f.name}`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  return <>
    <div className="ph"><div><h1>Income Tax on Salary</h1><p>Each employee's tax regime and investment declaration for the year. TDS on each payslip is the year's estimated tax, less tax already deducted, spread over the months left. The new regime is the default; the old regime needs the employee's choice and proofs.</p></div>
      <div className="tools rp-bar"><input className="in" type="month" value={month} onChange={e => setMonth(e.target.value)} /></div></div>
    <Tabs t="TAX1" go={go} />
    {err && <div className="cd empty">{err}</div>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>PAN</th><th>Regime</th><th className="num">Salary for Year (est.)</th><th className="num">Tax: New</th><th className="num">Tax: Old</th><th className="num">TDS So Far</th></tr></thead>
      <tbody>{d?.rows.length ? d.rows.map((r: any) => <tr key={r.id} className="click" onClick={() => { setMsg(''); setF({ id: r.id, name: r.name, regime: r.regime, items: { ...r.declaration } }); }}><td><b>{r.name}</b><small>{r.code}</small></td><td>{r.pan ?? <span className="pill warn">No PAN</span>}</td>
        <td>{r.regime === 'new' ? 'New' : 'Old'}{r.better !== r.regime && r.months_paid > 0 && <small>{r.better === 'new' ? 'New' : 'Old'} costs less</small>}</td><td className="num">{rs(r.projected_salary)}</td><td className="num">{rs(r.tax_new)}</td><td className="num">{rs(r.tax_old)}</td><td className="num">{rs(r.tds_so_far)}</td></tr>)
        : <tr><td colSpan={7} className="empty">{d ? 'No employees in service.' : 'Loading…'}</td></tr>}</tbody></table></div><p className="note">Salary for the year is worked out from posted payslips and the last payslip for the months still to come.</p></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.name}</h2><div className="fg">
        <label className="fld"><span>Tax Regime</span><select className="in" value={f.regime} onChange={e => setF({ ...f, regime: e.target.value })}><option value="new">New (default)</option><option value="old">Old (with deductions)</option></select></label>
        {DECL.map(([k, n]) => <label key={k} className="fld"><span>{n}</span><input className="in num" inputMode="numeric" value={f.items[k] ?? ''} onChange={e => setF({ ...f, items: { ...f.items, [k]: e.target.value } })} /></label>)}
        <label className="fld"><span>Metro city (Delhi, Mumbai, Kolkata, Chennai)</span><div className="hr-dow"><label><input type="checkbox" checked={!!f.items.metro} onChange={e => setF({ ...f, items: { ...f.items, metro: e.target.checked } })} />Yes</label></div></label>
        <label className="fld"><span>Landlord PAN (rent above ₹1 lakh a year)</span><input className="in" value={f.items.landlord_pan ?? ''} onChange={e => setF({ ...f, items: { ...f.items, landlord_pan: e.target.value.toUpperCase() } })} /></label>
      </div><p className="note">Under the new regime only the standard deduction applies; the rest is used under the old regime.</p>{msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

function Form130({ go }: Ctx) {
  const [year, setYear] = useState(fyNow()); const [emp, setEmp] = useState(''); const { data: emps } = useLoad<any[]>('/api/hr/employees');
  const { data: f, err } = useLoad<any>(emp ? `/api/payroll/form130/${emp}?year=${year}` : null);
  const c = f?.computation;
  return <>
    <div className="ph no-print"><div><h1>Form 130: Salary TDS Certificate</h1><p>The yearly certificate of tax deducted from salary (it replaces Form 16): Part A shows salary paid and tax deducted and deposited by quarter; Part B shows how the tax was worked out. Print or save as PDF for the employee.</p></div>
      <div className="tools rp-bar"><select className="in" value={year} onChange={e => setYear(e.target.value)}>{[0, 1, 2].map(i => { const y = String(+fyNow() - i); return <option key={y} value={y}>{y}-{String(+y.slice(2) + 1).padStart(2, '0')}</option>; })}</select>
        <select className="in" value={emp} onChange={e => setEmp(e.target.value)}><option value="">Choose employee…</option>{(emps ?? []).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select><button className="btn p" onClick={() => window.print()} disabled={!f}>Print / Save PDF</button></div></div>
    <Tabs t="F130" go={go} />
    {emp && err && <div className="cd empty">{err}</div>}
    {!emp && <div className="cd empty">Choose an employee to see the certificate.</div>}
    {f && <div className="cd inv ps"><div className="ps-h"><b>Form 130</b><span>Certificate of tax deducted at source on salary · tax year {f.year}</span></div>
      {f.missing.length > 0 && <p className="note no-print">Missing before issuing: {f.missing.join(', ')}.</p>}
      <dl className="kv ps-kv"><dt>Employer</dt><dd>{f.employer.name}</dd><dt>Employer PAN</dt><dd>{f.employer.pan || '—'}</dd><dt>TAN</dt><dd>{f.employer.tan || '—'}</dd>
        <dt>Employee</dt><dd>{f.employee.name}</dd><dt>Employee PAN</dt><dd>{f.employee.pan || '—'}</dd><dt>Period</dt><dd>{ddmmyyyy(f.employee.from)} to {ddmmyyyy(f.employee.to)}</dd></dl>
      <h3>Part A: tax deducted and deposited</h3>
      <table className="rp"><thead><tr><th>Quarter</th><th className="num">Salary Paid</th><th className="num">Tax Deducted</th><th>Deposited (challan)</th></tr></thead>
        <tbody>{f.quarters.map((q: any) => <tr key={q.q}><td>{q.q} · {q.name}</td><td className="num">{rs(q.paid)}</td><td className="num">{rs(q.tds)}</td><td>{q.deposited}</td></tr>)}</tbody>
        <tfoot><tr><td>Total</td><td className="num">{rs(f.quarters.reduce((a: number, q: any) => a + q.paid, 0))}</td><td className="num">{rs(f.tds_deducted)}</td><td /></tr></tfoot></table>
      <h3>Part B: how the tax was worked out ({c.regime === 'new' ? 'new' : 'old'} regime)</h3>
      <table className="rp"><tbody>
        {Object.entries(f.heads).map(([n, v]) => <tr key={n}><td>{n}</td><td className="num">{rs(v as number)}</td></tr>)}
        {c.exempt.map(([n, v]: any) => <tr key={n}><td>Less exempt: {n}</td><td className="num">−{rs(v)}</td></tr>)}
        {c.deductions.map(([n, v]: any) => <tr key={n}><td>Less: {n}</td><td className="num">−{rs(v)}</td></tr>)}
        <tr><td><b>Income from salary</b></td><td className="num"><b>{rs(c.income_from_salary)}</b></td></tr>
        {c.house_property ? <tr><td>Loss from house property (interest)</td><td className="num">{rs(c.house_property)}</td></tr> : null}
        {c.other_income ? <tr><td>Other income declared</td><td className="num">{rs(c.other_income)}</td></tr> : null}
        {c.chapter_via.map(([n, v]: any) => <tr key={n}><td>Less deduction: {n}</td><td className="num">−{rs(v)}</td></tr>)}
        <tr><td><b>Total income</b></td><td className="num"><b>{rs(c.total_income)}</b></td></tr>
        <tr><td>Tax on total income</td><td className="num">{rs(c.tax_on_income)}</td></tr>{c.rebate ? <tr><td>Less rebate</td><td className="num">−{rs(c.rebate)}</td></tr> : null}
        {c.surcharge ? <tr><td>Surcharge</td><td className="num">{rs(c.surcharge)}</td></tr> : null}<tr><td>Health and education cess 4%</td><td className="num">{rs(c.cess)}</td></tr>
        <tr><td><b>Tax for the year</b></td><td className="num"><b>{rs(c.tax)}</b></td></tr>
        {f.prev_tds ? <tr><td>Less tax deducted by earlier employer</td><td className="num">−{rs(f.prev_tds)}</td></tr> : null}
        <tr><td>Less tax deducted by this employer</td><td className="num">{f.tds_deducted ? '−' : ''}{rs(f.tds_deducted)}</td></tr>
        <tr><td><b>{f.payable >= 0 ? 'Tax still payable' : 'Tax deducted in excess'}</b></td><td className="num"><b>{rs(Math.abs(f.payable))}</b></td></tr></tbody></table>
      <p className="note">Figures from the posted salary in Numera. The employer verifies and signs (digital signature) before issue.</p></div>}
  </>;
}

function Form138({ go }: Ctx) {
  const [year, setYear] = useState(fyNow()); const [q, setQ] = useState('3'); const { data: d, err } = useLoad<any>(`/api/payroll/form138?year=${year}&q=${q}`);
  const exp = () => d && csv(`Form 138 ${year} Q${q}`, [['Month', 'Employee', 'PAN', 'Paid on', 'Amount paid', 'TDS', 'Remark'], ...d.rows.map((r: any) => [r.month, r.name, r.pan ?? '', r.paid_on, r.paid, r.tds, r.flag])]);
  return <>
    <div className="ph"><div><h1>Form 138: Quarterly Salary TDS Statement</h1><p>The quarter's salary paid and tax deducted for each employee, with the deposits made, ready for the quarterly statement (it replaces Form 24Q). Due {d ? d.due : '…'}.</p></div>
      <div className="tools rp-bar"><select className="in" value={year} onChange={e => setYear(e.target.value)}>{[0, 1, 2].map(i => { const y = String(+fyNow() - i); return <option key={y} value={y}>{y}-{String(+y.slice(2) + 1).padStart(2, '0')}</option>; })}</select>
        <select className="in" value={q} onChange={e => setQ(e.target.value)}>{['1', '2', '3', '4'].map(x => <option key={x} value={x}>Q{x}</option>)}</select><button className="btn" onClick={exp} disabled={!d?.rows.length}>Export</button></div></div>
    <Tabs t="F138" go={go} />
    {err && <div className="cd empty">{err}</div>}
    {d && <><div className="rp-cards"><div className="cd"><span>Salary paid</span><b>₹{rs(d.totals.paid)}</b></div><div className="cd"><span>TDS deducted</span><b>₹{rs(d.totals.tds)}</b></div><div className="cd"><span>TDS deposited</span><b>₹{rs(d.totals.deposited)}</b></div></div>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Month</th><th>Employee</th><th>PAN</th><th>Paid On</th><th className="num">Amount Paid</th><th className="num">TDS</th><th>Remark</th></tr></thead>
        <tbody>{d.rows.length ? d.rows.map((r: any, i: number) => <tr key={i}><td>{mname(r.month)}</td><td>{r.name}</td><td>{r.pan ?? ''}</td><td>{ddmmyyyy(r.paid_on)}</td><td className="num">{rs(r.paid)}</td><td className="num">{rs(r.tds)}</td><td>{r.flag}</td></tr>)
          : <tr><td colSpan={7} className="empty">No posted salary in this quarter.</td></tr>}</tbody></table></div></div>
      {d.deposits.length > 0 && <div className="cd"><h2 data-sn="1">Deposits</h2><div className="tw"><table className="rp"><thead><tr><th>Month</th><th>Challan</th><th>Date</th><th className="num">Amount</th></tr></thead>
        <tbody>{d.deposits.map((x: any, i: number) => <tr key={i}><td>{mname(x.month)}</td><td>{x.ref_no ?? ''}</td><td>{ddmmyyyy(x.date)}</td><td className="num">{rs(x.amount)}</td></tr>)}</tbody></table></div></div>}</>}
  </>;
}

function Loans({ go, toast }: Ctx) {
  const { data: rows, reload } = useLoad<any[]>('/api/payroll/loans'); const { data: emps } = useLoad<any[]>('/api/hr/employees'); const { data: leds } = useLoad<any[]>('/api/ledgers');
  const banks = (leds ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code));
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/payroll/loans', f); toast(`Paid out: ${r.voucher}`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const act = async (id: string, a: string, body: any = {}) => { try { await send('POST', `/api/payroll/loans/${id}/${a}`, body); reload(); } catch (e: any) { toast(e.message); } };
  return <>
    <div className="ph"><div><h1>Loans and Advances</h1><p>Money lent to employees or paid in advance of salary. It is paid from the bank here and recovered from salary each month until cleared; skip a month when needed, or take a direct repayment.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={() => { setMsg(''); setF({ employee_id: '', kind: 'advance', amount: '', emi: '', given_on: today(), start_month: today().slice(0, 7), bank_ledger_id: '', note: '' }); }}>New Loan or Advance</button></div></div>
    <Tabs t="LN01" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>Type</th><th>Given</th><th className="num">Amount</th><th className="num">Monthly</th><th className="num">Recovered</th><th className="num">Balance</th><th></th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id}><td><b>{r.name}</b><small>{r.code}{r.voucher ? ' · ' + r.voucher : ''}</small></td><td>{r.kind === 'loan' ? 'Loan' : 'Advance'}</td><td>{ddmmyyyy(r.given_on)}</td><td className="num">{rs(r.amount)}</td><td className="num">{rs(r.emi)}</td><td className="num">{rs(r.recovered)}</td>
        <td className="num"><b>{rs(r.balance)}</b>{r.balance > 0 && <small>{r.months_left} months{r.skip_months.length ? ` · skip ${r.skip_months.map(mname).join(', ')}` : ''}</small>}</td>
        <td className="row-act">{r.status === 'active' && r.balance > 0 && <button className="btn t" onClick={() => { const m = window.prompt('Skip recovery in which month? (YYYY-MM)', lastMonth()); if (m) act(r.id, 'skip', { month: m }); }}>Skip Month</button>}
          {r.status === 'active' && r.balance <= 0 && <button className="btn t" onClick={() => act(r.id, 'close')}>Close</button>}{r.status === 'closed' && <span className="pill mute">Closed</span>}</td></tr>)
        : <tr><td colSpan={8} className="empty">{rows ? 'No loans or advances.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Loan or Advance</h2><div className="fg">
        <label className="fld"><span>Employee</span><select className="in" value={f.employee_id} onChange={e => setF({ ...f, employee_id: e.target.value })}><option value="">Choose…</option>{(emps ?? []).filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <label className="fld"><span>Type</span><select className="in" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="advance">Salary advance</option><option value="loan">Loan</option></select></label>
        <label className="fld"><span>Amount ₹</span><input className="in num" inputMode="numeric" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
        <label className="fld"><span>Recover a Month ₹</span><input className="in num" inputMode="numeric" value={f.emi} onChange={e => setF({ ...f, emi: e.target.value })} /></label>
        <label className="fld"><span>Given On</span><DateInput className="in" value={f.given_on} onChange={e => setF({ ...f, given_on: e.target.value })} /></label>
        <label className="fld"><span>Recovery Starts</span><input className="in" type="month" value={f.start_month} onChange={e => setF({ ...f, start_month: e.target.value })} /></label>
        <label className="fld"><span>Paid From</span><select className="in" value={f.bank_ledger_id} onChange={e => setF({ ...f, bank_ledger_id: e.target.value })}><option value="">Choose…</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="fld"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <p className="note">An interest-free or cheap loan above ₹2 lakh can be a taxable perquisite; the CA should look at it.</p>{msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Pay Out</button></div></div></div>}</div>
  </>;
}

function Gratuity({ go, toast }: Ctx) {
  const [on, setOn] = useState(today()); const { data: d, err, reload } = useLoad<any>(`/api/payroll/gratuity?on=${on}`);
  const { data: leds } = useLoad<any[]>('/api/ledgers'); const banks = (leds ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code)); const [bank, setBank] = useState('');
  const provide = async () => { try { const r = await send('POST', '/api/payroll/gratuity/provision', { date: on }); toast(`Provision entry ${r.voucher}: ₹${rs(r.amount)}`); reload(); } catch (e: any) { toast(e.message); } };
  const pay = async (r: any) => { if (!bank) { toast('Choose the bank to pay from'); return; } try { const x = await send('POST', `/api/payroll/gratuity/pay/${r.employee_id}`, { bank_ledger_id: bank, date: on }); toast(`Gratuity ₹${rs(x.amount)} paid: ${x.voucher}`); reload(); } catch (e: any) { toast(e.message); } };
  return <>
    <div className="ph"><div><h1>Gratuity</h1><p>Gratuity earned by each employee: 15 days' wages (basic + DA, 26 working days a month) for each year of service, a part year over 6 months counting as a year, up to ₹20 lakh. Due after 5 years (1 year for fixed-term staff). Keep the provision in the books equal to the liability, and pay it when someone leaves.</p></div>
      <div className="tools rp-bar"><DateInput className="in" value={on} onChange={e => setOn(e.target.value)} /><select className="in" value={bank} onChange={e => setBank(e.target.value)}><option value="">Pay from…</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div></div>
    <Tabs t="GRT1" go={go} />
    {err && <div className="cd empty">{err}</div>}
    {d && <><div className="rp-cards"><div className="cd"><span>Liability</span><b>₹{rs(d.liability)}</b></div><div className="cd"><span>Provision in books</span><b>₹{rs(d.provision)}</b></div>
      <div className="cd"><span>Difference</span><b>₹{rs(d.difference)}</b><small>{Math.round(d.difference) !== 0 && <button className="btn t" onClick={provide}>Post Provision</button>}</small></div></div>
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>Joined</th><th className="num">Service</th><th className="num">Wages</th><th className="num">Gratuity</th><th>Due</th><th></th></tr></thead>
        <tbody>{d.rows.length ? d.rows.map((r: any) => <tr key={r.employee_id}><td><b>{r.name}</b><small>{r.code}{r.dol ? ' · left ' + ddmmyyyy(r.dol) : ''}</small></td><td>{ddmmyyyy(r.doj)}</td><td className="num">{Math.floor(r.months / 12)} y {r.months % 12} m</td><td className="num">{rs(r.wages)}</td><td className="num"><b>{rs(r.amount)}</b></td>
          <td>{r.paid ? <span className="pill ok">Paid</span> : r.eligible ? <span className="pill warn">Due on leaving</span> : <span className="pill mute">After {r.min_years} years</span>}</td>
          <td className="row-act">{!r.paid && r.eligible && <button className="btn t" onClick={() => pay(r)}>Pay</button>}</td></tr>)
          : <tr><td colSpan={7} className="empty">No employees.</td></tr>}</tbody></table></div><p className="note">Wages are from the latest posted payslip, with the Code on Wages 50% rule. For accounts under Ind AS 19 / AS 15 an actuarial valuation is still needed.</p></div></>}
  </>;
}

// FLW-14 Salary bank advice (letter to the bank + CSV for bulk upload) and FLW-15 payslips by email, from PY01.
const useEsc = (f: () => void) => useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') f(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [f]);

export function BankAdvice({ runId, toast, onClose }: { runId: string; toast: (m: string) => void; onClose: () => void }) {
  const { data: a, err } = useLoad<any>(`/api/payroll/runs/${runId}/bank-advice`); useEsc(onClose);
  if (err) return <div className="cd"><p className="msg bad">{err}</p></div>;
  if (!a) return <div className="cd"><p className="note cd-pad">Loading…</p></div>;
  return <div className="cd print-solo bank-advice"><h2 data-sn="8">Salary bank advice · {a.month_name}</h2>
    <div className="pad">
      <p className="print-only"><b>{a.company}</b></p>
      <p>Date: {ddmmyyyy(a.today)}</p>
      <p>To,<br />The Branch Manager{a.bank ? <><br />{a.bank}</> : null}</p>
      <p><b>Subject: Salary transfer for {a.month_name}</b></p>
      <p>Please debit our account{a.bank_acno ? ` No. ${a.bank_acno}` : ''} with ₹{plain(a.total)} ({a.words}) and credit the accounts below with the amounts shown, as salary for {a.month_name}.</p>
      <div className="tw"><table className="rp"><thead><tr><th>Sr.</th><th>Beneficiary</th><th>Account No.</th><th>IFSC</th><th className="num">Amount ₹</th></tr></thead>
        <tbody>{a.rows.map((r: any, i: number) => <tr key={r.code}><td>{i + 1}</td><td>{r.name}<small className="no-print">{r.code}</small></td><td className="code">{r.acno}</td><td className="code">{r.ifsc}</td><td className="num">{plain(r.net)}</td></tr>)}</tbody>
        <tfoot><tr className="tot"><td colSpan={4}>Total ({a.rows.length} employees)</td><td className="num">{plain(a.total)}</td></tr></tfoot></table></div>
      <p className="ba-sign">For {a.company}<br /><br /><br />Authorised Signatory</p>
      {a.missing.length > 0 && <p className="msg bad no-print">No bank account or IFSC for {a.missing.map((m: any) => `${m.name} (₹${plain(m.net)})`).join(', ')}: pay them separately or add the details in Employees.</p>}
    </div>
    <div className="foot no-print"><span className="r">{a.pay_voucher ? `Salary paid ${a.pay_voucher} on ${ddmmyyyy(a.paid_on)}` : 'Salary not paid in the books yet'}</span><button className="btn" onClick={onClose}>Close</button>
      <button className="btn" onClick={() => download(`/api/payroll/runs/${runId}/bank-advice.csv`, toast)}>Download CSV for Bank Upload</button><button className="btn p" onClick={() => window.print()}>Print Letter</button></div>
  </div>;
}

export function PayslipMail({ runId, toast, onClose }: { runId: string; toast: (m: string) => void; onClose: () => void }) {
  const { data, reload, err } = useLoad<any>(`/api/mail/payslips/${runId}`); useEsc(onClose);
  const [off, setOff] = useState<Set<string>>(new Set()); const [busy, setBusy] = useState(false); const [res, setRes] = useState<any>(null);
  if (err) return <div className="cd"><p className="msg bad">{err}</p></div>;
  if (!data) return <div className="cd"><p className="note cd-pad">Loading…</p></div>;
  const ready = data.rows.filter((r: any) => r.email && !off.has(r.id));
  const flip = (id: string) => { const n = new Set(off); if (n.has(id)) n.delete(id); else n.add(id); setOff(n); };
  const go = async () => { setBusy(true); try { const r = await send('POST', `/api/mail/payslips/${runId}`, { ids: ready.map((x: any) => x.id) }); setRes(r); toast(`${r.sent} payslip${r.sent === 1 ? '' : 's'} emailed`); reload(); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  return <div className="cd no-print mail-panel"><h2 data-sn="9">Email payslips</h2>
    {!data.configured && <p className="note cd-pad">Set up the mail server first (Settings › Setup › Email Settings, ML01).</p>}
    <div className="tw"><table className="rp"><thead><tr><th>Send</th><th>Employee</th><th>Email</th><th className="num">Net ₹</th><th>Sent</th></tr></thead><tbody>
      {data.rows.map((r: any) => <tr key={r.id}><td><input type="checkbox" aria-label={'Send to ' + r.name} disabled={!r.email} checked={!!r.email && !off.has(r.id)} onChange={() => flip(r.id)} /></td>
        <td>{r.name}<small>{r.code}</small></td><td>{r.email || <span className="muted">No email saved</span>}</td><td className="num">{plain(r.net)}</td><td>{r.sent_at || ''}</td></tr>)}</tbody></table></div>
    {res && <p className="note cd-pad">{res.sent} sent{res.failed ? `, ${res.failed} not sent (${res.errors.slice(0, 3).join('; ')})` : ''}{res.no_email.length ? `; no email for ${res.no_email.length}` : ''}.</p>}
    <div className="foot esc"><span className="r">{ready.length} of {data.rows.length} will get their payslip PDF</span><button className="btn" onClick={onClose}>Close</button>
      <button className="btn p" disabled={busy || !ready.length || !data.configured} onClick={go}>{busy ? 'Sending…' : `Email ${ready.length} Payslips`}</button></div>
  </div>;
}
