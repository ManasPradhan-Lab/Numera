// HR-07..11: BIO1 Device Attendance, SH01 Shifts, RS01 Shift Roster, FNF1 Full and Final, RC01 Job Openings, RC02 Candidates, OB01 Onboarding, APR1 Appraisals.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const NAMES: Record<string, string> = { BIO1: 'Device Attendance', SH01: 'Shifts', RS01: 'Shift Roster', FNF1: 'Full and Final Settlement', RC01: 'Job Openings', RC02: 'Candidates', OB01: 'Onboarding', APR1: 'Appraisals' };
const GROUP: Record<string, [string, string[]]> = { BIO1: ['Time and Leave', ['BIO1', 'SH01', 'RS01']], SH01: ['Time and Leave', ['BIO1', 'SH01', 'RS01']], RS01: ['Time and Leave', ['BIO1', 'SH01', 'RS01']],
  RC01: ['Hiring', ['RC01', 'RC02', 'OB01']], RC02: ['Hiring', ['RC01', 'RC02', 'OB01']], OB01: ['Hiring', ['RC01', 'RC02', 'OB01']], FNF1: ['People', ['FNF1']], APR1: ['Performance', ['APR1']] };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const today = () => new Date().toLocaleDateString('en-CA');
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const monday = (d: string) => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return addDays(d, w === 0 ? -6 : 1 - w); };
const b64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('The file could not be read')); r.readAsDataURL(f); });
const hm = (m?: number | null) => m ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : '';

export function HrmsScreens(c: Ctx) {
  const t = c.tab && NAMES[c.tab] ? c.tab : 'BIO1'; const [grp, tabs] = GROUP[t];
  return <div>
    <div className="path">HRMS › {grp} › <b>{NAMES[t]}</b></div>
    {t === 'BIO1' && <Device {...c} tabs={tabs} />}{t === 'SH01' && <Shifts {...c} tabs={tabs} />}{t === 'RS01' && <Roster {...c} tabs={tabs} />}
    {t === 'FNF1' && <Exits {...c} />}{t === 'RC01' && <Openings {...c} tabs={tabs} />}{t === 'RC02' && <Candidates {...c} tabs={tabs} />}{t === 'OB01' && <Onboarding {...c} tabs={tabs} />}
    {t === 'APR1' && <Appraisals {...c} />}
  </div>;
}
type P = Ctx & { tabs: string[] };
const Tabs = ({ t, tabs, go }: { t: string; tabs: string[]; go: (k: string) => void }) => <div className="cd"><div className="tabs">{tabs.map(k => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{NAMES[k]}</button>)}</div></div>;
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;

// ---------- BIO1 device attendance ----------
function Device({ go, toast, tabs }: P) {
  const [file, setFile] = useState<{ name: string; text?: string; file?: string } | null>(null); const [pv, setPv] = useState<any>(null); const [msg, setMsg] = useState(''); const [over, setOver] = useState(false);
  const [day, setDay] = useState(today()); const { data: reg, reload: reloadDay } = useLoad<any>(`/api/hrms/day?date=${day}`); const { data: imps, reload } = useLoad<any[]>('/api/hrms/punch-imports');
  const pick = async (f?: File) => { setPv(null); setMsg(''); if (!f) return; if (f.size > 8 * 1024 * 1024) { setMsg('The file is over 8 MB: export a shorter period from the device'); return; }
    try { const b = /\.xlsx$/i.test(f.name) ? { name: f.name, file: await b64(f) } : { name: f.name, text: await f.text() }; setFile(b); setPv(await send('POST', '/api/hrms/punches/preview', b)); } catch (x: any) { setMsg(x.message); } };
  const run = async () => { if (!file) return; setMsg(''); try { const r = await send('POST', '/api/hrms/punches/import', { ...file, overwrite: over });
    toast(`${r.days_marked} days marked from ${r.punches} punches` + (r.absent_days ? ` (${r.absent_days} absent: no punch)` : '') + (r.days_kept ? `, ${r.days_kept} kept as marked` : '')); setFile(null); setPv(null); reload(); reloadDay(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => reg && csv('Device attendance ' + day, [['Code', 'Name', 'Status', 'In', 'Out', 'Worked', 'Late (min)', 'OT hours', 'Punches', 'Note'], ...reg.rows.map((r: any) => [r.code, r.name, r.status ?? '', r.in_time ?? '', r.out_time ?? '', hm(r.worked_min), r.late_min ?? '', r.ot_hours ?? '', r.punches, r.note ?? ''])]);
  return <>
    <div className="ph"><div><h1>Device Attendance</h1><p>Load the punch file from the biometric or card machine: the device log (attlog.dat or .txt), a punch list, or a daily In/Out report in CSV or Excel. Employees are matched by the device number set on Shifts, or else by their employee code. Each day is marked present, half day or absent from the hours worked in their shift, with late coming and overtime. Working days with no punch at all are marked absent. Days marked by hand and approved leave are kept unless you choose to replace them.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Day</span><DateInput className="in" value={day} onChange={e => setDay(e.target.value)} /></label><button className="btn" onClick={exp} disabled={!reg}>Export</button></div></div>
    <Tabs t="BIO1" tabs={tabs} go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Load a Punch File</h2><div className="fg">
      <label className="fld"><span>File (.dat, .txt, .csv, .xlsx)</span><input className="in" type="file" accept=".dat,.txt,.csv,.tsv,.xlsx" onChange={e => pick(e.target.files?.[0])} /></label>
      <label className="fld"><span>Days Already Marked by Hand</span><div className="hr-dow"><label><input type="checkbox" checked={over} onChange={e => setOver(e.target.checked)} />Replace them with the device</label></div></label></div>
      {pv && <div className="note"><b>{pv.format}</b>: {pv.punches} punches from {ddmmyyyy(pv.from)} to {ddmmyyyy(pv.to)}; {pv.matched} matched to {pv.employees} employees{pv.skipped ? `; ${pv.skipped} lines skipped` : ''}.
        {pv.unknown.length > 0 && <> Not matched: {pv.unknown.slice(0, 12).map((u: any) => `${u.id} (${u.punches})`).join(', ')}{pv.unknown.length > 12 ? '…' : ''}. Give these device numbers to employees on Shifts.</>}</div>}
      <Err msg={msg} />
      <div className="foot"><span className="r"></span><button className="btn p" onClick={run} disabled={!pv || !pv.matched}>Import and Mark Attendance</button></div></div>
      <div className="cd"><h2 data-sn="2">Recent Imports</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>File</th><th>Format</th><th>Period</th><th className="num">Punches</th><th className="num">New</th><th className="num">Days</th><th>By</th></tr></thead>
        <tbody>{imps?.length ? imps.map(r => <tr key={r.id}><td>{r.at}</td><td>{r.file_name ?? ''}</td><td>{r.format}</td><td>{ddmmyyyy(r.from_date)} – {ddmmyyyy(r.to_date)}</td><td className="num">{r.punches}</td><td className="num">{r.new_punches}</td><td className="num">{r.days}</td><td>{r.by ?? ''}</td></tr>)
          : <tr><td colSpan={8} className="empty">{imps ? 'No files loaded yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Day Register, {ddmmyyyy(day)}</h2><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>Status</th><th>In</th><th>Out</th><th>Worked</th><th className="num">Late</th><th className="num">OT h</th></tr></thead>
        <tbody>{reg?.rows.length ? reg.rows.map((r: any) => <tr key={r.id} title={r.note ?? ''}><td><b>{r.name}</b><small>{r.code}</small></td><td>{r.status ? <span className={'pill ' + (r.status === 'P' ? 'ok' : r.status === 'A' ? 'bad' : r.status === 'H' ? 'warn' : 'mute')}>{r.status}</span> : ''}{r.source === 'device' ? <small>device</small> : null}</td>
          <td>{r.in_time ?? ''}</td><td>{r.out_time ?? (r.in_time ? '—' : '')}</td><td>{hm(r.worked_min)}</td><td className="num">{r.late_min ? r.late_min + 'm' : ''}</td><td className="num">{r.ot_hours || ''}</td></tr>)
          : <tr><td colSpan={7} className="empty">{reg ? 'No one in service on this day.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div></div>
  </>;
}

// ---------- SH01 shifts and device numbers ----------
const blankShift = () => ({ code: '', name: '', starts: '09:00', ends: '18:00', break_min: 60, grace_min: 10, full_hours: 8, half_hours: 4, ot_after_min: 30, is_active: true });
function Shifts({ go, toast, tabs }: P) {
  const { data: list, reload } = useLoad<any[]>('/api/hrms/shifts'); const { data: staff, reload: reloadStaff } = useLoad<any[]>('/api/hrms/staff');
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const save = async () => { setMsg(''); try { await send(f.id ? 'PUT' : 'POST', '/api/hrms/shifts' + (f.id ? '/' + f.id : ''), f); toast(`Shift ${f.code.toUpperCase()} saved`); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const setStaff = async (id: string, b: any) => { try { await send('PUT', '/api/hrms/staff/' + id, b); reloadStaff(); } catch (x: any) { toast(x.message); reloadStaff(); } };
  const fld = (k: string, label: string, p: any = {}) => <label className="fld"><span>{label}</span><input className="in" value={f[k] ?? ''} onChange={e => set(k, e.target.value)} {...p} /></label>;
  return <>
    <div className="ph"><div><h1>Shifts</h1><p>Set each shift's times, break, grace for late coming, and the hours for a full and a half day. A shift that ends before it starts runs overnight: punches after midnight count for the day it began. Below, give each employee their usual shift and their number on the attendance machine. To cut pay for repeated late coming (for example half a day for every 3 late marks), set the late rule in Company Settings under Payroll.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={() => { setMsg(''); setF(blankShift()); }}>New Shift</button></div></div>
    <Tabs t="SH01" tabs={tabs} go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Shift</th><th>Time</th><th>Break</th><th>Grace</th><th>Full / Half Day</th><th>OT After</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(s => <tr key={s.id} className="click" onClick={() => { setMsg(''); setF(s); }}><td>{s.code}</td><td><b>{s.name}</b></td><td>{s.starts} – {s.ends}</td><td>{s.break_min}m</td><td>{s.grace_min}m</td><td>{s.full_hours}h / {s.half_hours}h</td><td>{s.ot_after_min}m</td><td><span className={'pill ' + (s.is_active ? 'ok' : 'mute')}>{s.is_active ? 'In use' : 'Not used'}</span></td></tr>)
        : <tr><td colSpan={8} className="empty">{list ? 'No shifts yet: everyone works the general shift, 9:00 to 18:00 with a 1-hour break. Add shifts with New Shift.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="1">Employees, Shifts and Device Numbers</h2><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>Department</th><th>Usual Shift</th><th>Device No.</th><th>Weekly Off</th></tr></thead>
        <tbody>{staff?.filter(e => e.active).map(e => <tr key={e.id}><td><b>{e.name}</b><small>{e.code}</small></td><td>{e.department ?? ''}</td>
          <td><select className="in" value={e.shift_id ?? ''} onChange={x => setStaff(e.id, { shift_id: x.target.value || null })}><option value="">General / first shift</option>{(list ?? []).filter(s => s.is_active).map(s => <option key={s.id} value={s.id}>{s.code} {s.name}</option>)}</select></td>
          <td><input className="in" defaultValue={e.device_id ?? ''} key={e.device_id ?? ''} placeholder="As on the machine" onBlur={x => x.target.value !== (e.device_id ?? '') && setStaff(e.id, { device_id: x.target.value })} /></td>
          <td>{e.weekly_off.map((d: number) => DOW[d]).join(', ')}</td></tr>)}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? `${f.code} ${f.name}` : 'New Shift'}</h2><div className="fg">
        {fld('code', 'Code (up to 6)', { maxLength: 6, autoFocus: true })}{fld('name', 'Name')}{fld('starts', 'Starts', { type: 'time' })}{fld('ends', 'Ends', { type: 'time' })}
        {fld('break_min', 'Break (minutes)', { inputMode: 'numeric' })}{fld('grace_min', 'Grace for Late (minutes)', { inputMode: 'numeric' })}{fld('full_hours', 'Hours for a Full Day', { inputMode: 'decimal' })}{fld('half_hours', 'Hours for a Half Day', { inputMode: 'decimal' })}
        {fld('ot_after_min', 'Overtime After (minutes over a full day)', { inputMode: 'numeric' })}
        <label className="fld"><span>Status</span><div className="hr-dow"><label><input type="checkbox" checked={f.is_active} onChange={e => set('is_active', e.target.checked)} />In use</label></div></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- RS01 roster ----------
function Roster({ go, toast, tabs }: P) {
  const [from, setFrom] = useState(monday(today())); const { data: r, reload } = useLoad<any>(`/api/hrms/roster?from=${from}&days=7`);
  const [edits, setEdits] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('');
  const shiftCode = (id: string | null) => id === null ? 'Off' : r?.shifts.find((s: any) => s.id === id)?.code ?? 'GEN';
  const save = async () => { setMsg(''); const cells = Object.entries(edits).map(([k, v]) => { const [employee_id, date] = [k.slice(0, 36), k.slice(37)]; return { employee_id, date, shift_id: v === 'off' ? null : v }; });
    try { const x = await send('PUT', '/api/hrms/roster', { cells }); toast(`${x.saved} roster days saved`); setEdits({}); reload(); } catch (e: any) { setMsg(e.message); } };
  const fillWeek = (s: string) => { if (!r) return; const e: Record<string, string> = { ...edits }; for (const row of r.rows) for (const c of row.cells) if (c.shift_id !== null) e[row.id + '|' + c.d] = s; setEdits(e); };
  return <>
    <div className="ph"><div><h1>Shift Roster</h1><p>Plan who works which shift each day of the week. Without a roster entry an employee works their usual shift, with their weekly offs. Choose Off to give a different day off, or Usual to go back to the normal pattern. Device attendance uses the roster to judge hours, late coming and night shifts.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={() => setFrom(addDays(from, -7))}>Previous Week</button><label className="rp-d"><span>Week of</span><DateInput className="in" value={from} onChange={e => e.target.value && setFrom(monday(e.target.value))} /></label><button className="btn" onClick={() => setFrom(addDays(from, 7))}>Next Week</button>
        {(r?.shifts?.length ?? 0) > 0 && <select className="in" value="" onChange={e => e.target.value && fillWeek(e.target.value)}><option value="">Put everyone on…</option>{r.shifts.filter((s: any) => s.is_active).map((s: any) => <option key={s.id} value={s.id}>{s.code} {s.name}</option>)}</select>}
        <button className="btn p" onClick={save} disabled={!Object.keys(edits).length}>Save Roster</button></div></div>
    <Tabs t="RS01" tabs={tabs} go={go} />
    {r && <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Employee</th>{r.days.map((d: string) => <th key={d}>{DOW[new Date(d + 'T00:00:00Z').getUTCDay()]} {+d.slice(8)}</th>)}</tr></thead>
      <tbody>{r.rows.length ? r.rows.map((row: any) => <tr key={row.id}><td><b>{row.name}</b><small>{row.code}</small></td>{row.cells.map((c: any) => { const k = row.id + '|' + c.d; const v = edits[k] ?? (c.set ? (c.shift_id ?? 'off') : 'default');
        return <td key={c.d}><select className={'in' + (edits[k] ? ' chg' : '')} value={v} onChange={e => setEdits({ ...edits, [k]: e.target.value })} title={c.set ? 'Set on the roster' : 'Usual pattern'}>
          <option value="default">Usual ({shiftCode(c.set ? row.shift_id : c.shift_id)})</option><option value="off">Off</option>{r.shifts.filter((s: any) => s.is_active).map((s: any) => <option key={s.id} value={s.id}>{s.code}</option>)}</select></td>; })}</tr>)
        : <tr><td colSpan={8} className="empty">No employees in service this week.</td></tr>}</tbody></table></div><Err msg={msg} />
      <p className="note">{r.shifts.length ? r.shifts.map((s: any) => `${s.code}: ${s.starts}–${s.ends}`).join(' · ') : 'No shifts yet: add them on Shifts.'}</p></div>}
  </>;
}

// ---------- FNF1 full and final ----------
function Exits({ toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/hrms/exits'); const { data: staff } = useLoad<any[]>('/api/hrms/staff'); const { data: leds } = useLoad<any[]>('/api/ledgers');
  const [f, setF] = useState<any>(null); const [pv, setPv] = useState<any>(null); const [msg, setMsg] = useState(''); const [bank, setBank] = useState(''); const [payOn, setPayOn] = useState(today());
  const banks = (leds ?? []).filter(l => ['bank', 'cash', 'bod'].includes(l.group_code));
  const set = (k: string, v: any) => { setF({ ...f, [k]: v }); setPv(null); };
  const body = () => ({ ...f, notice_days: Number(f.notice_days) || 0, notice_served: Number(f.notice_served) || 0, extra: f.extra.filter((x: any) => Number(x.amount) > 0) });
  const work = async () => { setMsg(''); try { setPv(await send('POST', '/api/hrms/exits/preview', body())); } catch (x: any) { setMsg(x.message); } };
  const save = async () => { setMsg(''); try { const r = await send('POST', '/api/hrms/exits', body()); toast('Settlement saved as draft'); setF(null); setPv(null); reload(); openOne(r.id); } catch (x: any) { setMsg(x.message); } };
  const [cur, setCur] = useState<any>(null);
  const openOne = async (id: string) => { setMsg(''); try { setCur(await send('GET', '/api/hrms/exits/' + id)); setF(null); } catch (x: any) { toast(x.message); } };
  const act = async (what: string, b: any = {}) => { setMsg(''); try { const r = await send('POST', `/api/hrms/exits/${cur.id}/${what}`, b); toast(what === 'post' ? `Posted as journal ${r.voucher}` : what === 'pay' ? `Paid: ${r.pay_voucher}` : 'Settlement cancelled'); reload(); what === 'cancel' ? setCur(null) : setCur(r); } catch (x: any) { setMsg(x.message); } };
  const cancel = () => { const reason = cur.status === 'draft' ? 'draft' : window.prompt('Reason for cancelling this settlement'); if (reason) act('cancel', { reason }); };
  const lines = (ls: any[]) => <table className="rp"><thead><tr><th>Item</th><th className="num">Pay</th><th className="num">Recover</th></tr></thead><tbody>{ls.map((l, i) => <tr key={i}><td>{l.name}</td><td className="num">{l.kind === 'earning' ? amt(l.amount) : ''}</td><td className="num">{l.kind !== 'earning' ? amt(l.amount) : ''}</td></tr>)}</tbody></table>;
  const start = () => { setCur(null); setPv(null); setMsg(''); setF({ employee_id: '', resign_date: today(), last_day: today(), notice_days: 30, notice_served: 30, reason: '', waive_notice: false, encash: true, extra: [{ name: 'Bonus due', kind: 'earning', amount: '' }, { name: 'Other recovery', kind: 'deduction', amount: '' }] }); };
  const ST: Record<string, string> = { draft: 'warn', posted: 'info', paid: 'ok', cancelled: 'mute' };
  return <>
    <div className="ph"><div><h1>Full and Final Settlement</h1><p>When someone leaves: their last month's salary up to the last day, earned leave encashed at (Basic + DA) / 26 a day, gratuity after 5 years (1 year for fixed-term), less notice not served, loans and advances still due, and any other dues. Post makes one journal (gratuity comes out of the provision first) and sets the leaving date; Pay records the payment. They drop out of later payroll runs.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={start}>New Settlement</button></div></div>
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>Last Day</th><th className="num">Net Payable</th><th>Journal</th><th>Payment</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(x => <tr key={x.id} className="click" onClick={() => openOne(x.id)}><td><b>{x.name}</b><small>{x.code}</small></td><td>{ddmmyyyy(x.last_day)}</td><td className="num">{amt(x.total)}</td><td>{x.voucher ?? ''}</td><td>{x.pay_voucher ?? ''}</td><td><span className={'pill ' + ST[x.status]}>{x.status[0].toUpperCase() + x.status.slice(1)}</span></td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No settlements yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Settlement</h2><div className="fg">
        <label className="fld"><span>Employee</span><select className="in" autoFocus value={f.employee_id} onChange={e => set('employee_id', e.target.value)}><option value="">Choose…</option>{(staff ?? []).filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.code} {e.name}</option>)}</select></label>
        <label className="fld"><span>Resigned On</span><DateInput className="in" value={f.resign_date} onChange={e => set('resign_date', e.target.value)} /></label>
        <label className="fld"><span>Last Working Day</span><DateInput className="in" value={f.last_day} onChange={e => set('last_day', e.target.value)} /></label>
        <label className="fld"><span>Reason</span><input className="in" value={f.reason} onChange={e => set('reason', e.target.value)} /></label>
        <label className="fld"><span>Notice Period (days)</span><input className="in" inputMode="numeric" value={f.notice_days} onChange={e => set('notice_days', e.target.value)} /></label>
        <label className="fld"><span>Notice Served (days)</span><input className="in" inputMode="numeric" value={f.notice_served} onChange={e => set('notice_served', e.target.value)} /></label>
        <label className="fld"><span>Options</span><div className="hr-dow"><label><input type="checkbox" checked={f.waive_notice} onChange={e => set('waive_notice', e.target.checked)} />Waive notice recovery</label><label><input type="checkbox" checked={f.encash} onChange={e => set('encash', e.target.checked)} />Encash earned leave</label></div></label>
        {f.extra.map((x: any, i: number) => <label className="fld" key={i}><span>{x.kind === 'earning' ? 'Other Amount to Pay' : 'Other Amount to Recover'}</span><div className="hr-dow"><input className="in" value={x.name} onChange={e => set('extra', f.extra.map((y: any, j: number) => j === i ? { ...y, name: e.target.value } : y))} />
          <input className="in" inputMode="decimal" placeholder="Amount" value={x.amount} onChange={e => set('extra', f.extra.map((y: any, j: number) => j === i ? { ...y, amount: e.target.value } : y))} /></div></label>)}</div>
        {pv && <>{lines(pv.lines)}<p className="note"><b>Net {pv.total >= 0 ? 'payable to' : 'recoverable from'} {pv.employee.name}: ₹{amt(Math.abs(pv.total))}</b>{pv.notes.length ? ' · ' + pv.notes.join(' · ') : ''}</p></>}
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button>{pv ? <button className="btn p" onClick={save}>Save Draft</button> : <button className="btn p" onClick={work} disabled={!f.employee_id}>Work Out</button>}</div></div></div>}
      {cur && <div className="col view"><div className="cd"><h2 data-sn="2">{cur.name} ({cur.code})</h2>
        <p className="note">Resigned {ddmmyyyy(cur.resign_date)} · last day {ddmmyyyy(cur.last_day)} · notice {cur.notice_served} of {cur.notice_days} days served{cur.reason ? ' · ' + cur.reason : ''}</p>
        {lines(cur.lines)}<p className="note"><b>Net {cur.total >= 0 ? 'payable' : 'recoverable'}: ₹{amt(Math.abs(cur.total))}</b>{cur.voucher ? ` · journal ${cur.voucher}` : ''}{cur.pay_voucher ? ` · paid by ${cur.pay_voucher}` : ''}</p>
        {cur.status === 'posted' && cur.total > 0 && <div className="fg"><label className="fld"><span>Pay From</span><select className="in" value={bank} onChange={e => setBank(e.target.value)}><option value="">Choose…</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <label className="fld"><span>Paid On</span><DateInput className="in" value={payOn} onChange={e => setPayOn(e.target.value)} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{cur.status !== 'cancelled' && <button className="btn" onClick={cancel}>Cancel Settlement</button>}<span className="r"></span><button className="btn" onClick={() => setCur(null)}>Close</button>
          {cur.status === 'draft' && <button className="btn p" onClick={() => act('post')}>Post</button>}
          {cur.status === 'posted' && cur.total > 0 && <button className="btn p" onClick={() => act('pay', { bank_ledger_id: bank, date: payOn })} disabled={!bank}>Pay</button>}</div></div></div>}</div>
  </>;
}

// ---------- RC01 openings, RC02 candidates, OB01 onboarding ----------
const OST: Record<string, [string, string]> = { open: ['Open', 'ok'], on_hold: ['On Hold', 'warn'], closed: ['Closed', 'mute'] };
function Openings({ go, toast, tabs }: P) {
  const { data: list, reload } = useLoad<any[]>('/api/hrms/openings'); const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const save = async () => { setMsg(''); try { await send(f.id ? 'PUT' : 'POST', '/api/hrms/openings' + (f.id ? '/' + f.id : ''), f); toast(`${f.title} saved`); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  return <>
    <div className="ph"><div><h1>Job Openings</h1><p>The posts you are hiring for. Candidates are added against an opening on Candidates; once enough of them join, the opening closes by itself.</p></div>
      <div className="tools rp-bar"><button className="btn p" onClick={() => { setMsg(''); setF({ title: '', department: '', openings: 1, description: '', status: 'open' }); }}>New Opening</button></div></div>
    <Tabs t="RC01" tabs={tabs} go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Post</th><th>Department</th><th className="num">Openings</th><th className="num">Candidates</th><th className="num">Joined</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(o => <tr key={o.id} className="click" onClick={() => { setMsg(''); setF({ ...o, department: o.department ?? '', description: o.description ?? '' }); }}><td><b>{o.title}</b></td><td>{o.department ?? ''}</td><td className="num">{o.openings}</td><td className="num">{o.candidates}</td><td className="num">{o.joined}</td><td><span className={'pill ' + OST[o.status][1]}>{OST[o.status][0]}</span></td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No openings yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.title : 'New Opening'}</h2><div className="fg">
        <label className="fld"><span>Job Title</span><input className="in" autoFocus value={f.title} onChange={e => set('title', e.target.value)} /></label>
        <label className="fld"><span>Department</span><input className="in" value={f.department} onChange={e => set('department', e.target.value)} /></label>
        <label className="fld"><span>Number of Openings</span><input className="in" inputMode="numeric" value={f.openings} onChange={e => set('openings', e.target.value)} /></label>
        <label className="fld"><span>Status</span><select className="in" value={f.status} onChange={e => set('status', e.target.value)}>{Object.entries(OST).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld wide"><span>Description</span><textarea className="in" rows={4} value={f.description} onChange={e => set('description', e.target.value)} /></label></div>
        <Err msg={msg} /><div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}
const STAGES: [string, string, string][] = [['applied', 'Applied', 'mute'], ['screening', 'Screening', 'info'], ['interview', 'Interview', 'info'], ['offer', 'Offer', 'warn'], ['joined', 'Joined', 'ok'], ['rejected', 'Rejected', 'bad'], ['withdrawn', 'Withdrawn', 'mute']];
const stage = (s: string) => STAGES.find(x => x[0] === s) ?? STAGES[0];
function Candidates({ go, toast, tabs }: P) {
  const [op, setOp] = useState(''); const { data: opens } = useLoad<any[]>('/api/hrms/openings'); const { data: list, reload } = useLoad<any[]>('/api/hrms/candidates' + (op ? '?opening_id=' + op : ''));
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState(''); const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const save = async () => { setMsg(''); try {
    if (!f.id) await send('POST', '/api/hrms/candidates', { ...f, opening_id: f.opening_id || null });
    else await send('PUT', '/api/hrms/candidates/' + f.id, { stage: f.stage, note: f.note, rating: f.rating, offered_ctc: f.offered_ctc, joining_date: f.joining_date || null });
    toast(`${f.name} saved`); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const join = async () => { setMsg(''); try { const r = await send('POST', `/api/hrms/candidates/${f.id}/join`, { doj: f.joining_date || undefined }); toast(`${f.name} joined as ${r.code}: onboarding list started`); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => list && csv('Candidates', [['Name', 'Opening', 'Phone', 'E-mail', 'Source', 'Stage', 'Expected CTC', 'Offered CTC', 'Joining', 'Added'], ...list.map(x => [x.name, x.opening ?? '', x.phone ?? '', x.email ?? '', x.source ?? '', stage(x.stage)[1], x.expected_ctc ?? '', x.offered_ctc ?? '', x.joining_date ?? '', x.added])]);
  return <>
    <div className="ph"><div><h1>Candidates</h1><p>Everyone who applied, and where they are: applied, screening, interview, offer, then joined (or rejected / withdrawn). Each change keeps a note with who made it. Join makes the employee record and starts their onboarding list.</p></div>
      <div className="tools rp-bar"><select className="in" value={op} onChange={e => setOp(e.target.value)}><option value="">All openings</option>{(opens ?? []).map(o => <option key={o.id} value={o.id}>{o.title}</option>)}</select><button className="btn" onClick={exp} disabled={!list}>Export</button>
        <button className="btn p" onClick={() => { setMsg(''); setF({ opening_id: op, name: '', phone: '', email: '', source: '', expected_ctc: '', note: '' }); }}>Add Candidate</button></div></div>
    <Tabs t="RC02" tabs={tabs} go={go} />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Candidate</th><th>Opening</th><th>Source</th><th className="num">Expected CTC</th><th>Stage</th><th>Added</th></tr></thead>
      <tbody>{list?.length ? list.map(x => <tr key={x.id} className="click" onClick={() => { setMsg(''); setF({ ...x, note: '', rating: x.notes.filter((n: any) => n.rating).slice(-1)[0]?.rating ?? '', offered_ctc: x.offered_ctc ?? '', joining_date: x.joining_date ?? '' }); }}>
        <td><b>{x.name}</b><small>{[x.phone, x.email].filter(Boolean).join(' · ')}</small></td><td>{x.opening ?? ''}</td><td>{x.source ?? ''}</td><td className="num">{amt(x.expected_ctc)}</td><td><span className={'pill ' + stage(x.stage)[2]}>{stage(x.stage)[1]}</span></td><td>{ddmmyyyy(x.added)}</td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No candidates yet.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">{f.id ? f.name : 'Add Candidate'}</h2>{!f.id ? <div className="fg">
        <label className="fld"><span>Opening</span><select className="in" value={f.opening_id} onChange={e => set('opening_id', e.target.value)}><option value="">None</option>{(opens ?? []).filter(o => o.status === 'open').map(o => <option key={o.id} value={o.id}>{o.title}</option>)}</select></label>
        <label className="fld"><span>Name</span><input className="in" autoFocus={!f.id} value={f.name} onChange={e => set('name', e.target.value)} /></label>
        <label className="fld"><span>Mobile</span><input className="in" inputMode="tel" value={f.phone} onChange={e => set('phone', e.target.value)} /></label>
        <label className="fld"><span>E-mail</span><input className="in" value={f.email} onChange={e => set('email', e.target.value)} /></label>
        <label className="fld"><span>Source</span><input className="in" list="rc-src" value={f.source} onChange={e => set('source', e.target.value)} /><datalist id="rc-src"><option value="Referral" /><option value="Job portal" /><option value="Walk-in" /><option value="Consultant" /><option value="Campus" /></datalist></label>
        <label className="fld"><span>Expected CTC (a year)</span><input className="in" inputMode="decimal" value={f.expected_ctc} onChange={e => set('expected_ctc', e.target.value)} /></label>
        <label className="fld wide"><span>Note</span><textarea className="in" rows={3} value={f.note} onChange={e => set('note', e.target.value)} /></label></div>
        : <><div className="fg">
          <label className="fld"><span>Stage</span><select className="in" value={f.stage} onChange={e => set('stage', e.target.value)} disabled={f.stage === 'joined'}>{STAGES.filter(s => s[0] !== 'joined' || f.stage === 'joined').map(s => <option key={s[0]} value={s[0]}>{s[1]}</option>)}</select></label>
          <label className="fld"><span>Rating (1 to 5)</span><input className="in" inputMode="numeric" value={f.rating} onChange={e => set('rating', e.target.value)} /></label>
          <label className="fld"><span>Offered CTC (a year)</span><input className="in" inputMode="decimal" value={f.offered_ctc} onChange={e => set('offered_ctc', e.target.value)} /></label>
          <label className="fld"><span>Joining Date</span><DateInput className="in" value={f.joining_date} onChange={e => set('joining_date', e.target.value)} /></label>
          <label className="fld wide"><span>Add a Note</span><textarea className="in" rows={3} value={f.note} onChange={e => set('note', e.target.value)} /></label></div>
          <table className="rp"><thead><tr><th>When</th><th>By</th><th>Stage</th><th>Note</th></tr></thead><tbody>{f.notes.map((n: any, i: number) => <tr key={i}><td>{ddmmyyyy(n.at)}</td><td>{n.by}</td><td>{stage(n.stage)[1]}</td><td>{n.text ?? ''}{n.rating ? ` (rated ${n.rating})` : ''}</td></tr>)}</tbody></table></>}
        <Err msg={msg} /><div className="foot">{f.id && !f.employee_id && ['applied', 'screening', 'interview', 'offer'].includes(f.stage) && <button className="btn" onClick={join}>Join as Employee</button>}<span className="r"></span>
          <button className="btn" onClick={() => setF(null)}>Close</button>{f.stage !== 'joined' && <button className="btn p" onClick={save}>Save</button>}</div></div></div>}</div>
  </>;
}
function Onboarding({ go, toast, tabs }: P) {
  const { data: list, reload } = useLoad<any[]>('/api/hrms/onboarding'); const { data: staff } = useLoad<any[]>('/api/hrms/staff'); const [add, setAdd] = useState('');
  const tick = async (t: any) => { try { await send('PUT', '/api/hrms/onboarding/task/' + t.id, { done: !t.done }); reload(); } catch (x: any) { toast(x.message); } };
  const start = async () => { try { await send('POST', '/api/hrms/onboarding/' + add, {}); setAdd(''); reload(); } catch (x: any) { toast(x.message); } };
  const has = new Set((list ?? []).map(x => x.employee_id));
  return <>
    <div className="ph"><div><h1>Onboarding</h1><p>The joining checklist for each new employee: papers collected, bank and PF details, salary structure, login and induction. It starts by itself when a candidate joins; you can start it for anyone else here.</p></div>
      <div className="tools rp-bar"><select className="in" value={add} onChange={e => setAdd(e.target.value)}><option value="">Start a checklist for…</option>{(staff ?? []).filter(e => e.active && !has.has(e.id)).map(e => <option key={e.id} value={e.id}>{e.code} {e.name}</option>)}</select><button className="btn p" onClick={start} disabled={!add}>Start Checklist</button></div></div>
    <Tabs t="OB01" tabs={tabs} go={go} />
    {list?.length ? <div className="ob-grid">{list.map(x => <div className="cd" key={x.employee_id}><h2 data-sn="1">{x.name} <small>{x.code} · joined {ddmmyyyy(x.doj)}</small></h2>
      <div className="meter ok"><span style={{ width: `${Math.round(x.done / x.total * 100)}%` }} /></div><p className="note">{x.done} of {x.total} done</p>
      <ul className="ob-list">{x.tasks.map((t: any) => <li key={t.id}><label><input type="checkbox" checked={t.done} onChange={() => tick(t)} />{t.item}{t.done_on ? <small>{ddmmyyyy(t.done_on)}</small> : null}</label></li>)}</ul></div>)}</div>
      : <div className="cd empty">{list ? 'No onboarding lists yet. They start when a candidate joins.' : 'Loading…'}</div>}
  </>;
}

// ---------- APR1 appraisals ----------
const AST: Record<string, [string, string]> = { goals: ['Setting Goals', 'mute'], self: ['Self Review', 'info'], manager: ['Manager Review', 'warn'], closed: ['Closed', 'ok'] };
function Appraisals({ toast }: Ctx) {
  const { data: cycles, reload } = useLoad<any[]>('/api/hrms/cycles'); const [cy, setCy] = useState(''); const sel = cy || cycles?.[0]?.id || '';
  const { data: cyc, reload: reloadCyc } = useLoad<any>(sel ? '/api/hrms/cycles/' + sel : null);
  const [nc, setNc] = useState<any>(null); const [a, setA] = useState<any>(null); const [msg, setMsg] = useState('');
  const fy = () => { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return { name: `Annual review ${y}-${String(y + 1).slice(2)}`, period_from: `${y}-04-01`, period_to: `${y + 1}-03-31` }; };
  const make = async () => { setMsg(''); try { const r = await send('POST', '/api/hrms/cycles', nc); toast(`${r.people} appraisals started`); setNc(null); setCy(r.id); reload(); } catch (x: any) { setMsg(x.message); } };
  const save = async (advance: boolean) => { setMsg(''); try { const r = await send('PUT', '/api/hrms/appraisals/' + a.id, { goals: a.goals.map((g: any) => ({ ...g, weight: Number(g.weight) || 0 })), self_note: a.self_note, manager_note: a.manager_note, increment_pct: a.increment_pct === '' ? null : a.increment_pct, increment_from: a.increment_from || null, advance });
    toast(advance ? `Moved to ${AST[r.status][0]}` : 'Saved'); reloadCyc(); reload(); setA(advance && r.status !== a.status ? { ...a, status: r.status, rating: r.rating } : { ...a, rating: r.rating }); } catch (x: any) { setMsg(x.message); } };
  const apply = async () => { setMsg(''); try { await send('POST', `/api/hrms/appraisals/${a.id}/apply`, {}); toast(`New salary structure from ${ddmmyyyy(a.increment_from)}`); setA(null); reloadCyc(); } catch (x: any) { setMsg(x.message); } };
  const closeCycle = async () => { if (!window.confirm('Close this cycle? No more changes can be made to its reviews.')) return; try { await send('POST', `/api/hrms/cycles/${sel}/close`, {}); reload(); reloadCyc(); } catch (x: any) { toast(x.message); } };
  const g = (i: number, k: string, v: any) => setA({ ...a, goals: a.goals.map((x: any, j: number) => j === i ? { ...x, [k]: v } : x) });
  const wsum = a ? a.goals.reduce((s: number, x: any) => s + (Number(x.weight) || 0), 0) : 0; const ro = !a || a.status === 'closed' || cyc?.status === 'closed';
  return <>
    <div className="ph"><div><h1>Appraisals</h1><p>A review cycle for everyone in service: set weighted goals (they add up to 100), the employee scores themselves, then the manager scores each goal from 1 to 5. The rating is the weighted manager score. An increment set in the review becomes a new salary structure from the date you give.</p></div>
      <div className="tools rp-bar"><select className="in" value={sel} onChange={e => { setCy(e.target.value); setA(null); }}>{(cycles ?? []).map(y => <option key={y.id} value={y.id}>{y.name}{y.status === 'closed' ? ' (closed)' : ''}</option>)}</select>
        {cyc?.status === 'open' && <button className="btn" onClick={closeCycle}>Close Cycle</button>}<button className="btn p" onClick={() => { setMsg(''); setA(null); setNc(fy()); }}>New Review Cycle</button></div></div>
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Employee</th><th>Reviewer</th><th className="num">Goals</th><th className="num">Rating</th><th className="num">Increment</th><th>Stage</th></tr></thead>
      <tbody>{cyc?.appraisals?.length ? cyc.appraisals.map((x: any) => <tr key={x.id} className="click" onClick={() => { setMsg(''); setNc(null); setA({ ...x, self_note: x.self_note ?? '', manager_note: x.manager_note ?? '', increment_pct: x.increment_pct ?? '', increment_from: x.increment_from ?? '' }); }}>
        <td><b>{x.name}</b><small>{x.code}{x.designation ? ' · ' + x.designation : ''}</small></td><td>{x.reviewer ?? 'Owner'}</td><td className="num">{x.goals.length}</td><td className="num">{x.rating ?? ''}</td><td className="num">{x.increment_pct ? x.increment_pct + '%' : ''}{x.structure_id ? ' ✓' : ''}</td><td><span className={'pill ' + AST[x.status][1]}>{AST[x.status][0]}</span></td></tr>)
        : <tr><td colSpan={6} className="empty">{cycles?.length === 0 ? 'No review cycles yet. Start one with New Review Cycle.' : cyc ? 'No one in this cycle.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {nc && <div className="col view"><div className="cd"><h2 data-sn="1">New Review Cycle</h2><div className="fg">
        <label className="fld"><span>Name</span><input className="in" autoFocus value={nc.name} onChange={e => setNc({ ...nc, name: e.target.value })} /></label>
        <label className="fld"><span>Period From</span><DateInput className="in" value={nc.period_from} onChange={e => setNc({ ...nc, period_from: e.target.value })} /></label>
        <label className="fld"><span>Period To</span><DateInput className="in" value={nc.period_to} onChange={e => setNc({ ...nc, period_to: e.target.value })} /></label></div>
        <p className="note">A review is made for everyone in service during the period.</p><Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setNc(null)}>Close</button><button className="btn p" onClick={make}>Start Cycle</button></div></div></div>}
      {a && <div className="col view"><div className="cd"><h2 data-sn="2">{a.name} <small>{AST[a.status][0]}{a.rating != null ? ` · rating ${a.rating}` : ''}</small></h2>
        <table className="rp ap-goals"><thead><tr><th>Goal</th><th className="num">Weight</th><th className="num">Self</th><th className="num">Manager</th><th>Comment</th></tr></thead>
          <tbody>{a.goals.map((x: any, i: number) => <tr key={i}><td><input className="in" value={x.goal} disabled={ro || a.status !== 'goals'} onChange={e => g(i, 'goal', e.target.value)} /></td>
            <td><input className="in num" inputMode="numeric" value={x.weight} disabled={ro || a.status !== 'goals'} onChange={e => g(i, 'weight', e.target.value)} /></td>
            <td><input className="in num" inputMode="decimal" value={x.self ?? ''} disabled={ro || a.status !== 'self'} onChange={e => g(i, 'self', e.target.value)} /></td>
            <td><input className="in num" inputMode="decimal" value={x.manager ?? ''} disabled={ro || a.status !== 'manager'} onChange={e => g(i, 'manager', e.target.value)} /></td>
            <td><input className="in" value={x.comment ?? ''} disabled={ro} onChange={e => g(i, 'comment', e.target.value)} /></td></tr>)}
            <tr><td>{!ro && a.status === 'goals' && <button className="btn" onClick={() => setA({ ...a, goals: [...a.goals, { goal: '', weight: '' }] })} disabled={a.goals.length >= 15}>Add Goal</button>}</td><td className="num"><b>{wsum}</b></td><td colSpan={3}>{wsum !== 100 && a.goals.length ? <small>Weights must add up to 100</small> : null}</td></tr></tbody></table>
        <div className="fg">
          <label className="fld wide"><span>Employee's Note</span><textarea className="in" rows={2} value={a.self_note} disabled={ro} onChange={e => setA({ ...a, self_note: e.target.value })} /></label>
          <label className="fld wide"><span>Manager's Note</span><textarea className="in" rows={2} value={a.manager_note} disabled={ro} onChange={e => setA({ ...a, manager_note: e.target.value })} /></label>
          <label className="fld"><span>Increment %</span><input className="in" inputMode="decimal" value={a.increment_pct} disabled={ro} onChange={e => setA({ ...a, increment_pct: e.target.value })} /></label>
          <label className="fld"><span>Increment From</span><DateInput className="in" value={a.increment_from} disabled={ro} onChange={e => setA({ ...a, increment_from: e.target.value })} /></label></div>
        <Err msg={msg} />
        <div className="foot">{!ro && <button className="btn" onClick={() => save(false)}>Save</button>}<span className="r"></span><button className="btn" onClick={() => setA(null)}>Close</button>
          {!ro && <button className="btn p" onClick={() => save(true)}>{a.status === 'goals' ? 'Send for Self Review' : a.status === 'self' ? 'Send to Manager' : 'Close Review'}</button>}
          {a.status === 'closed' && Number(a.increment_pct) > 0 && !a.structure_id && <button className="btn p" onClick={apply}>Apply Increment</button>}</div></div></div>}</div>
  </>;
}
