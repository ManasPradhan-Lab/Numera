// EM01 Employees, AT01 Attendance and LV01 Leave (HR-01). The month's attendance totals (paid days, loss of pay, overtime) feed payroll.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { EM01: 'Employees', AT01: 'Attendance', LV01: 'Leave' };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const NEXT: Record<string, string> = { '': 'P', P: 'A', A: 'H', H: 'L', L: '', WO: 'P', HO: 'P' };
const LST: Record<string, [string, string]> = { pending: ['Waiting', 'warn'], approved: ['Approved', 'ok'], rejected: ['Rejected', 'bad'], cancelled: ['Cancelled', 'mute'] };
const today = () => new Date().toLocaleDateString('en-CA');
const blank = () => ({ nps_pran: '', nps_er_pct: 0, nps_ee_pct: 0, fixed_term: false, name: '', code: '', doj: today(), department: '', designation: '', travel_grade: '', gender: '', dob: '', phone: '', email: '', pan: '', uan: '', esic_no: '', aadhaar_last4: '', pf_on: true, esi_on: true, pt_state: '', manager_id: '', weekly_off: [0], bank: { acno: '', ifsc: '', name: '' }, dol: '' });

export function HrScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'EM01';
  return <div>
    <div className="path">HRMS › {t === "EM01" ? "People" : "Time and Leave"} › <b>{TABS[t]}</b></div>
    {t === 'EM01' && <Employees {...c} />}{t === 'AT01' && <Attendance {...c} />}{t === 'LV01' && <Leave {...c} />}
  </div>;
}
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;

function Employees({ go, toast }: Ctx) {
  const [q, setQ] = useState(''); const { data: rows, err, reload } = useLoad<any[]>(`/api/hr/employees?q=${encodeURIComponent(q)}`);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const open = async (id: string) => { setMsg(''); try { const e = await send('GET', '/api/hr/employees/' + id); setF({ ...blank(), ...Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v ?? ''])), bank: { acno: '', ifsc: '', name: '', ...(e.bank || {}) } }); } catch (x: any) { toast(x.message); } };
  const save = async () => { setMsg(''); try { const b = { ...f, manager_id: f.manager_id || null, pt_state: f.pt_state || null, dol: f.dol || null };
    const r = await send(f.id ? 'PUT' : 'POST', '/api/hr/employees' + (f.id ? '/' + f.id : ''), b); toast(`${r.name} (${r.code}) saved`); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const fld = (k: string, label: string, p: any = {}) => <label className="fld"><span>{label}</span><input className="in" value={f[k] ?? ''} onChange={e => set(k, e.target.value)} {...p} /></label>;
  const exp = () => rows && csv('Employees', [['Code', 'Name', 'Department', 'Designation', 'Joined', 'Left', 'Manager', 'PF', 'ESI'], ...rows.map(r => [r.code, r.name, r.department ?? '', r.designation ?? '', r.doj, r.dol ?? '', r.manager ?? '', r.pf_on ? 'Yes' : 'No', r.esi_on ? 'Yes' : 'No'])]);
  return <>
    <div className="ph"><div><h1>Employees</h1><p>Everyone on the payroll: joining and leaving dates, department, manager, weekly offs, PF, ESI and professional tax, and the bank account salary goes to. Only the last 4 digits of Aadhaar are kept.</p></div>
      <div className="tools rp-bar"><input className="in" placeholder="Find name, code or department" value={q} onChange={e => setQ(e.target.value)} /><button className="btn" onClick={exp} disabled={!rows}>Export</button><button className="btn p" onClick={() => { setMsg(''); setF(blank()); }}>New Employee</button></div></div>
    <Tabs t="EM01" go={go} />
    {err && <div className="cd empty">{err}</div>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Name</th><th>Department</th><th>Manager</th><th>Joined</th><th>PF / ESI</th><th>Status</th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id} className="click" onClick={() => open(r.id)}><td>{r.code}</td><td><b>{r.name}</b><small>{r.designation ?? ''}</small></td><td>{r.department ?? ''}</td><td>{r.manager ?? ''}</td>
        <td>{ddmmyyyy(r.doj)}</td><td>{[r.pf_on && 'PF', r.esi_on && 'ESI'].filter(Boolean).join(' · ')}</td><td><span className={'pill ' + (r.active ? 'ok' : 'mute')}>{r.active ? 'Working' : 'Left ' + ddmmyyyy(r.dol)}</span></td></tr>)
        : <tr><td colSpan={7} className="empty">{rows ? 'No employees yet. Add the first one with New Employee.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.name : 'New Employee'}</h2><div className="fg">
        {fld('name', 'Name')}{fld('code', 'Code (blank = next number)')}{fld('doj', 'Date of Joining', { type: 'date' })}{fld('dol', 'Date of Leaving', { type: 'date' })}
        {fld('department', 'Department')}{fld('designation', 'Designation')}{fld('travel_grade', 'Travel grade')}
        <label className="fld"><span>Manager</span><select className="in" value={f.manager_id ?? ''} onChange={e => set('manager_id', e.target.value)}><option value="">None</option>{(rows ?? []).filter(r => r.id !== f.id).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label className="fld"><span>Gender</span><select className="in" value={f.gender ?? ''} onChange={e => set('gender', e.target.value)}><option value="">—</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select></label>
        {fld('dob', 'Date of Birth', { type: 'date' })}{fld('phone', 'Mobile', { inputMode: 'tel' })}{fld('email', 'Email')}
        <label className="fld"><span>Weekly Off</span><div className="hr-dow">{DOW.map((d, i) => <label key={d}><input type="checkbox" checked={f.weekly_off.includes(i)} onChange={e => set('weekly_off', e.target.checked ? [...f.weekly_off, i] : f.weekly_off.filter((x: number) => x !== i))} />{d}</label>)}</div></label>
        {fld('pan', 'PAN')}{fld('aadhaar_last4', 'Aadhaar (last 4 digits)', { inputMode: 'numeric', maxLength: 4 })}{fld('uan', 'UAN (PF)', { inputMode: 'numeric' })}{fld('esic_no', 'ESIC Number', { inputMode: 'numeric' })}
        <label className="fld"><span>PF / ESI</span><div className="hr-dow"><label><input type="checkbox" checked={f.pf_on} onChange={e => set('pf_on', e.target.checked)} />PF</label><label><input type="checkbox" checked={f.esi_on} onChange={e => set('esi_on', e.target.checked)} />ESI</label></div></label>
        {fld('pt_state', 'Professional Tax State Code (e.g. 27)', { inputMode: 'numeric', maxLength: 2 })}
        {fld('nps_pran', 'NPS PRAN', { inputMode: 'numeric', maxLength: 12 })}{fld('nps_er_pct', 'Employer NPS % of Basic + DA (up to 14)', { inputMode: 'decimal' })}{fld('nps_ee_pct', 'Employee NPS %', { inputMode: 'decimal' })}
        <label className="fld"><span>Employment</span><div className="hr-dow"><label><input type="checkbox" checked={!!f.fixed_term} onChange={e => set('fixed_term', e.target.checked)} />Fixed-term (gratuity after 1 year)</label></div></label>
        <label className="fld"><span>Bank Account No</span><input className="in" value={f.bank.acno ?? ''} onChange={e => set('bank', { ...f.bank, acno: e.target.value })} /></label>
        <label className="fld"><span>IFSC</span><input className="in" value={f.bank.ifsc ?? ''} onChange={e => set('bank', { ...f.bank, ifsc: e.target.value.toUpperCase() })} /></label>
      </div>{msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

function Attendance({ go, toast }: Ctx) {
  const [month, setMonth] = useState(today().slice(0, 7)); const { data: m, err, reload } = useLoad<any>(`/api/hr/attendance?month=${month}`);
  const [hol, setHol] = useState({ date: '', name: '' });
  const mark = async (empId: string, cell: any) => { const s = NEXT[cell.s ?? ''] ?? 'P';
    try { await send('PUT', `/api/hr/attendance/${empId}/${cell.d}`, { status: s }); reload(); } catch (x: any) { toast(x.message); } };
  const allPresent = async (d: string) => { if (!m) return; const marks = m.rows.filter((r: any) => { const c = r.cells.find((x: any) => x.d === d); return c && c.s === '' && c.src === 'none'; }).map((r: any) => ({ employee_id: r.id, date: d, status: 'P' }));
    if (!marks.length) { toast('Everyone is already marked on ' + ddmmyyyy(d)); return; }
    try { await send('POST', '/api/hr/attendance/bulk', { marks }); toast(`${marks.length} marked present on ${ddmmyyyy(d)}`); reload(); } catch (x: any) { toast(x.message); } };
  const addHol = async () => { try { await send('PUT', '/api/hr/holidays/' + hol.date, { name: hol.name }); setHol({ date: '', name: '' }); reload(); } catch (x: any) { toast(x.message); } };
  const exp = () => m && csv('Attendance ' + month, [['Code', 'Name', ...m.days.map((d: string) => d.slice(8)), 'Present', 'Paid leave', 'LOP', 'Paid days', 'OT hours'],
    ...m.rows.map((r: any) => [r.code, r.name, ...r.cells.map((x: any) => x.s ?? '-'), r.totals.present, r.totals.paid_leave, r.totals.lop, r.totals.paid_days, r.totals.ot_hours])]);
  return <>
    <div className="ph"><div><h1>Attendance</h1><p>Click a day to mark it: P present, A absent, H half day, L leave, click again to clear. Weekly offs, holidays and approved leave fill in by themselves. Paid days and loss of pay at the right go to payroll.</p></div>
      <div className="tools rp-bar"><input className="in" type="month" value={month} onChange={e => setMonth(e.target.value)} /><button className="btn" onClick={() => allPresent(today())} disabled={!m || today().slice(0, 7) !== month}>Mark Today Present</button><button className="btn" onClick={exp} disabled={!m}>Export</button></div></div>
    <Tabs t="AT01" go={go} />
    {err && <div className="cd empty">{err}</div>}
    {m && <div className="cd"><div className="tw"><table className="rp hr-att"><thead><tr><th>Employee</th>{m.days.map((d: string) => { const w = new Date(d + 'T00:00:00Z').getUTCDay();
      return <th key={d} title={m.holidays[d] || DOW[w]} className={m.holidays[d] ? 'ho' : ''}>{+d.slice(8)}<small>{DOW[w][0]}</small></th>; })}<th>Present</th><th>Leave</th><th>LOP</th><th>Paid Days</th><th>OT</th></tr></thead>
      <tbody>{m.rows.length ? m.rows.map((r: any) => <tr key={r.id}><td><b>{r.name}</b><small>{r.code}</small></td>
        {r.cells.map((x: any) => x.s === null ? <td key={x.d} className="na" /> : <td key={x.d} className={'c ' + (x.s || 'blank') + (x.src === 'marked' ? '' : ' auto')} title={(x.leave ? x.leave + ' · ' : '') + (m.holidays[x.d] ?? '') + (x.ot ? ` · OT ${x.ot} h` : '')}>
          <button onClick={() => mark(r.id, x)}>{x.s || '·'}</button></td>)}
        <td className="num">{r.totals.present}</td><td className="num">{r.totals.paid_leave || ''}</td><td className="num">{r.totals.lop || ''}</td><td className="num"><b>{r.totals.paid_days}</b></td><td className="num">{r.totals.ot_hours || ''}</td></tr>)
        : <tr><td colSpan={m.days.length + 6} className="empty">No employees in service this month.</td></tr>}</tbody></table></div>
      <p className="note">{Object.keys(m.holidays).length ? 'Holidays: ' + Object.entries(m.holidays).map(([d, n]) => `${ddmmyyyy(d)} ${n}`).join(', ') : 'No holidays this month.'}</p>
      <div className="fg hr-hol"><label className="fld"><span>Holiday Date</span><DateInput className="in" value={hol.date} onChange={e => setHol({ ...hol, date: e.target.value })} /></label>
        <label className="fld"><span>Holiday Name (blank removes it)</span><input className="in" value={hol.name} onChange={e => setHol({ ...hol, name: e.target.value })} /></label>
        <div className="fld"><span>&nbsp;</span><button className="btn" onClick={addHol} disabled={!hol.date}>Save Holiday</button></div></div></div>}
  </>;
}

function Leave({ go, toast }: Ctx) {
  const [st, setSt] = useState('pending'); const { data: rows, err, reload } = useLoad<any[]>(`/api/hr/leaves?status=${st}`);
  const { data: emps } = useLoad<any[]>('/api/hr/employees'); const { data: types } = useLoad<any[]>('/api/hr/leave-types');
  const [f, setF] = useState<any>({ employee_id: '', type: 'CL', from_date: today(), to_date: today(), half_day: false, reason: '' }); const [msg, setMsg] = useState('');
  const { data: bal } = useLoad<any[]>(f.employee_id ? `/api/hr/leave-balance/${f.employee_id}?on=${f.from_date || today()}` : null);
  const apply = async () => { setMsg(''); try { const r = await send('POST', '/api/hr/leaves', f); toast(`Leave for ${r.days} day(s) sent for approval`); setF({ ...f, reason: '' }); reload(); } catch (x: any) { setMsg(x.message); } };
  const act = async (id: string, a: string) => { try { await send('POST', `/api/hr/leaves/${id}/${a}`, {}); reload(); } catch (x: any) { toast(x.message); } };
  return <>
    <div className="ph"><div><h1>Leave</h1><p>Leave requests and balances. Leave days skip weekly offs and holidays; paid leave cannot go past the balance (use Leave Without Pay for the rest, which counts as loss of pay). The manager or the office approves; nobody approves their own leave. The leave year is April to March.</p></div>
      <div className="tools rp-bar"><select className="in" value={st} onChange={e => setSt(e.target.value)}><option value="">All</option>{Object.entries(LST).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></div></div>
    <Tabs t="LV01" go={go} />
    {err && <div className="cd empty">{err}</div>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>Leave</th><th>From</th><th>To</th><th className="num">Days</th><th>Reason</th><th>Status</th><th></th></tr></thead>
      <tbody>{rows?.length ? rows.map(r => <tr key={r.id}><td><b>{r.employee}</b><small>{r.code}</small></td><td>{r.type_name}</td><td>{ddmmyyyy(r.from_date)}</td><td>{ddmmyyyy(r.to_date)}</td><td className="num">{r.days}</td><td>{r.reason ?? ''}</td>
        <td><span className={'pill ' + LST[r.status][1]}>{LST[r.status][0]}</span>{r.decided_by && <small>{r.decided_by}</small>}</td>
        <td className="row-act">{r.status === 'pending' && <><button className="btn t" onClick={() => act(r.id, 'approve')}>Approve</button><button className="btn t" onClick={() => act(r.id, 'reject')}>Reject</button></>}
          {['pending', 'approved'].includes(r.status) && <button className="btn t" onClick={() => act(r.id, 'cancel')}>Cancel</button>}</td></tr>)
        : <tr><td colSpan={8} className="empty">{rows ? 'No leave requests here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="1">Apply for Leave</h2><div className="fg">
        <label className="fld"><span>Employee</span><select className="in" value={f.employee_id} onChange={e => setF({ ...f, employee_id: e.target.value })}><option value="">Choose…</option>{(emps ?? []).filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
        <label className="fld"><span>Leave Type</span><select className="in" value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{(types ?? []).filter(x => x.is_active).map(x => <option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
        <label className="fld"><span>From</span><DateInput className="in" value={f.from_date} onChange={e => setF({ ...f, from_date: e.target.value, to_date: f.to_date < e.target.value ? e.target.value : f.to_date })} /></label>
        <label className="fld"><span>To</span><DateInput className="in" value={f.to_date} disabled={f.half_day} onChange={e => setF({ ...f, to_date: e.target.value })} /></label>
        <label className="fld"><span>Half Day</span><div className="hr-dow"><label><input type="checkbox" checked={f.half_day} onChange={e => setF({ ...f, half_day: e.target.checked, to_date: f.from_date })} />Only half a day</label></div></label>
        <label className="fld"><span>Reason</span><input className="in" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></label>
      </div>{msg && <ul className="errs"><li>{msg}</li></ul>}
        {bal && <table className="rp"><thead><tr><th>Balance</th><th className="num">Carried</th><th className="num">Earned</th><th className="num">Taken</th><th className="num">Waiting</th><th className="num">Left</th></tr></thead>
          <tbody>{bal.filter(b => b.paid).map(b => <tr key={b.code}><td>{b.name}</td><td className="num">{b.opening}</td><td className="num">{b.earned}</td><td className="num">{b.taken}</td><td className="num">{b.pending || ''}</td><td className="num"><b>{b.balance}</b></td></tr>)}</tbody></table>}
        <div className="foot"><span className="r"></span><button className="btn p" onClick={apply} disabled={!f.employee_id}>Apply</button></div></div></div></div>
  </>;
}
