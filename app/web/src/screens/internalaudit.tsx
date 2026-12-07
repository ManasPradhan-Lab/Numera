// IA-01..03 Internal audit: RCM1 Risks and Controls (control tests, checks run on the books), CRO1 CARO 2020 Checklist (evidence from the books),
// SOD1 Duties Check (role conflicts and what users actually did), AUQ1 Audit Queries (raise, answer, close or send back).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { RCM1: 'Risks and Controls', CRO1: 'CARO 2020 Checklist', SOD1: 'Duties Check', AUQ1: 'Audit Queries' };
const STATE: Record<string, [string, string]> = { effective: ['Effective', 'ok'], deficient: ['Deficient', 'bad'], system_ok: ['Check passes', 'ok'], system_flag: ['Check flags', 'bad'], not_tested: ['Not tested', 'warn'], inactive: ['Not in use', 'mute'],
  open: ['Open', 'warn'], ok: ['Nothing to report', 'ok'], qualified: ['To report', 'bad'], na: ['Not applicable', 'mute'], answered: ['Answered', 'ok'], closed: ['Closed', 'mute'] };
const RESULT: Record<string, string> = { effective: 'Effective', deficient: 'Deficient', significant: 'Significant deficiency', material_weakness: 'Material weakness' };
const NATURE: Record<string, string> = { manual: 'Manual', automated: 'Automated', it_dependent: 'IT dependent' };
const FREQ = ['each', 'daily', 'weekly', 'monthly', 'quarterly', 'yearly'];
const FREQ_N: Record<string, string> = { each: 'Each time', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };
const today = () => new Date().toLocaleDateString('en-CA');
const plus = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
const fyNow = () => { const d = today(); const y = +d.slice(0, 4) - (d.slice(5) < '04-01' ? 1 : 0); return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;

export function InternalAuditScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'RCM1';
  return <div>
    <div className="path">Finance › Internal Audit › <b>{TABS[t]}</b></div>
    {t === 'RCM1' && <Controls {...c} />}{t === 'CRO1' && <Caro {...c} />}{t === 'SOD1' && <Duties {...c} />}{t === 'AUQ1' && <Queries {...c} />}
  </div>;
}

// ---------- RCM1 ----------
function Controls({ go, toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/audit/controls'); const rows: any[] = data?.rows ?? [];
  const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>(null); const [tf, setTf] = useState<any>(null); const [msg, setMsg] = useState('');
  const set = (k: string, v: any) => setF({ ...f, [k]: v }); const tset = (k: string, v: any) => setTf({ ...tf, [k]: v });
  const open = (r: any) => { setMsg(''); setF(null); setSel(r); setTf({ period: '', tested_on: today(), sample_size: '', exceptions: '0', result: 'effective', note: '', action: '' }); };
  const saveC = async () => { setMsg(''); try { if (f.id) await send('PUT', '/api/audit/controls/' + f.id, f); else await send('POST', '/api/audit/controls', f); toast('Control saved'); setF(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const saveT = async () => { setMsg(''); try { await send('POST', `/api/audit/controls/${sel.id}/tests`, tf); toast(`Test of ${sel.code} recorded`); setSel(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => csv('Risk and Control Matrix', [['Code', 'Process', 'Risk', 'Control', 'Type', 'Nature', 'Frequency', 'Key', 'Owner', 'State', 'Last tested', 'Result', 'Check on books'],
    ...rows.map(r => [r.code, r.process, r.risk, r.control, r.control_type, NATURE[r.nature], FREQ_N[r.frequency], r.is_key ? 'Yes' : 'No', r.owner ?? '', STATE[r.state]?.[0] ?? r.state, r.last_test?.tested_on ?? '', r.last_test ? RESULT[r.last_test.result] : '', r.system?.detail ?? ''])]);
  return <>
    <div className="ph"><div><h1>Risks and Controls</h1><p>The risk and control matrix for internal financial controls: each process, what can go wrong, the control that stops it and how often it runs. Record each test with sample, exceptions and result; where Numera can check a control on the books itself it shows the result.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!rows.length}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ code: '', process: '', risk: '', control: '', control_type: 'preventive', nature: 'manual', frequency: 'monthly', owner: '', is_key: true, test_steps: '', active: true }); }}>New Control</button></div></div>
    <Tabs t="RCM1" go={go} />
    <section className="kp">{(data?.processes ?? []).map((p: any) => <div key={p.process}><small>{p.process}</small><b>{p.effective} of {p.controls}</b><small>{p.deficient ? `${p.deficient} deficient` : p.not_tested ? `${p.not_tested} not tested` : 'all working'}</small></div>)}</section>
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Code</th><th>Process</th><th>Risk</th><th>Control</th><th>How Often</th><th>State</th><th>Last Test</th></tr></thead>
      <tbody>{rows.length ? rows.map(r => <tr key={r.id} className="click" onClick={() => open(r)}><td className="mono">{r.code}</td><td>{r.process}</td><td className="wr">{r.risk}</td><td className="wr">{r.control}<small>{r.control_type === 'preventive' ? 'Preventive' : 'Detective'} · {NATURE[r.nature]}{r.is_key ? ' · Key' : ''}</small></td><td>{FREQ_N[r.frequency]}</td>
        <td><Pill s={r.state} />{r.system && !r.last_test ? <small>{r.system.detail}</small> : null}</td><td>{r.last_test ? <>{ddmmyyyy(r.last_test.tested_on)}<small>{r.last_test.period} · {r.last_test.exceptions} of {r.last_test.sample_size} exceptions</small></> : ''}</td></tr>)
        : <tr><td colSpan={7} className="empty">{data ? 'No controls.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && !f && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.code} · {sel.process}</h2>
        <p className="note"><b>Risk:</b> {sel.risk}<br /><b>Control:</b> {sel.control}{sel.test_steps ? <><br /><b>How to test:</b> {sel.test_steps}</> : null}{sel.system ? <><br /><b>Check on the books:</b> {sel.system.detail}</> : null}</p>
        <h2 data-sn="2">Record a Test</h2><div className="fg">
          <label className="fld"><span>Period Tested</span><input className="in" autoFocus value={tf.period} placeholder="Q3 2026-27" onChange={e => tset('period', e.target.value)} /></label>
          <label className="fld"><span>Tested On</span><DateInput className="in" value={tf.tested_on} onChange={e => tset('tested_on', e.target.value)} /></label>
          <label className="fld"><span>Sample Size</span><input className="in" value={tf.sample_size} onChange={e => tset('sample_size', e.target.value)} /></label>
          <label className="fld"><span>Exceptions</span><input className="in" value={tf.exceptions} onChange={e => tset('exceptions', e.target.value)} /></label>
          <label className="fld"><span>Result</span><select className="in" value={tf.result} onChange={e => tset('result', e.target.value)}>{Object.entries(RESULT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fld wide"><span>Note</span><input className="in" value={tf.note} placeholder="What was looked at; why exceptions do not matter" onChange={e => tset('note', e.target.value)} /></label>
          {tf.result !== 'effective' && <label className="fld wide"><span>Remediation Agreed</span><input className="in" value={tf.action} onChange={e => tset('action', e.target.value)} /></label>}</div>
        <Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => setF({ ...sel, owner: sel.owner ?? '', test_steps: sel.test_steps ?? '' })}>Edit Control</button><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={saveT}>Save Test</button></div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="3">{f.id ? `Edit ${f.code}` : 'New Control'}</h2><div className="fg">
        {!f.id && <label className="fld"><span>Code</span><input className="in" autoFocus value={f.code} placeholder="Given if blank" onChange={e => set('code', e.target.value)} /></label>}
        <label className="fld"><span>Process</span><input className="in" list="ia-proc" value={f.process} onChange={e => set('process', e.target.value)} /></label>
        <datalist id="ia-proc">{[...new Set(rows.map(r => r.process))].map(p => <option key={p} value={p} />)}</datalist>
        <label className="fld wide"><span>Risk</span><input className="in" value={f.risk} placeholder="What can go wrong" onChange={e => set('risk', e.target.value)} /></label>
        <label className="fld wide"><span>Control</span><input className="in" value={f.control} placeholder="What stops it or finds it" onChange={e => set('control', e.target.value)} /></label>
        <label className="fld"><span>Type</span><select className="in" value={f.control_type} onChange={e => set('control_type', e.target.value)}><option value="preventive">Preventive</option><option value="detective">Detective</option></select></label>
        <label className="fld"><span>Nature</span><select className="in" value={f.nature} onChange={e => set('nature', e.target.value)}>{Object.entries(NATURE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>How Often</span><select className="in" value={f.frequency} onChange={e => set('frequency', e.target.value)}>{FREQ.map(k => <option key={k} value={k}>{FREQ_N[k]}</option>)}</select></label>
        <label className="fld"><span>Control Owner</span><input className="in" value={f.owner} onChange={e => set('owner', e.target.value)} /></label>
        <label className="fld wide"><span>How to Test</span><input className="in" value={f.test_steps} placeholder="Pick 25 entries in the quarter and check approval" onChange={e => set('test_steps', e.target.value)} /></label>
        <label className="chkl"><input type="checkbox" checked={f.is_key} onChange={e => set('is_key', e.target.checked)} /><span>Key control</span></label>
        <label className="chkl"><input type="checkbox" checked={f.active} onChange={e => set('active', e.target.checked)} /><span>In use</span></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={saveC}>Save Control</button></div></div></div>}</div>
  </>;
}

// ---------- CRO1 ----------
function Caro({ go, toast }: Ctx) {
  const [fy, setFy] = useState(fyNow()); const { data, reload } = useLoad<any>('/api/audit/caro?fy=' + fy); const rows: any[] = data?.rows ?? [];
  const [sel, setSel] = useState<any>(null); const [msg, setMsg] = useState('');
  const fys = [0, 1, 2].map(k => { const y = +fyNow().slice(0, 4) - k; return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; });
  const save = async () => { setMsg(''); try { await send('PUT', '/api/audit/caro/' + encodeURIComponent(sel.clause), { fy, status: sel.status, remark: sel.remark }); toast(`${sel.clause} saved`); setSel(null); reload(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => csv(`CARO 2020 FY ${fy}`, [['Clause', 'Subject', 'Status', 'Remark', 'Evidence from the books', 'Reviewed by', 'On'], ...rows.map(r => [r.clause, r.subject, STATE[r.status]?.[0], r.remark, r.evidence.join(' | '), r.reviewed_by ?? '', r.reviewed_on ?? ''])]);
  return <>
    <div className="ph"><div><h1>CARO 2020 Checklist</h1><p>Paragraph 3 of the Companies (Auditor's Report) Order, 2020, clause by clause, with what the books show for each. Mark each clause once looked at; anything to report needs the remark the auditor will use.</p></div>
      <div className="tools rp-bar"><select className="in" aria-label="Year" value={fy} onChange={e => { setFy(e.target.value); setSel(null); }}>{fys.map(y => <option key={y} value={y}>FY {y}</option>)}</select>
        <button className="btn" onClick={() => window.print()}>Print</button><button className="btn p" onClick={exp} disabled={!rows.length}>Export</button></div></div>
    <Tabs t="CRO1" go={go} />
    {data && <section className="kp"><div><small>Clauses Reviewed</small><b>{data.done} of {rows.length}</b></div><div><small>To Report</small><b>{data.qualified}</b></div><div><small>Still Open</small><b>{rows.length - data.done}</b></div></section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Clause</th><th>Subject</th><th>What the Books Show</th><th>Status</th></tr></thead>
      <tbody>{rows.length ? rows.map(r => <tr key={r.clause} className="click" onClick={() => { setMsg(''); setSel({ ...r }); }}><td className="mono">{r.clause}</td><td>{r.subject}</td>
        <td className="wr">{r.evidence.length ? r.evidence.map((e: string, i: number) => <small key={i}>{e}</small>) : <small>Check by enquiry and documents</small>}</td><td><Pill s={r.status} />{r.remark ? <small>{r.remark}</small> : null}</td></tr>)
        : <tr><td colSpan={4} className="empty">Loading…</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.clause} · {sel.subject}</h2><p className="note">{sel.ask}</p>
        {sel.evidence.length ? <ul className="note">{sel.evidence.map((e: string, i: number) => <li key={i}>{e}</li>)}</ul> : null}
        <div className="fg"><label className="fld"><span>Status</span><select className="in" autoFocus value={sel.status} onChange={e => setSel({ ...sel, status: e.target.value })}>{['open', 'ok', 'qualified', 'na'].map(k => <option key={k} value={k}>{STATE[k][0]}</option>)}</select></label>
          <label className="fld wide"><span>Remark for the Report</span><input className="in" value={sel.remark} onChange={e => setSel({ ...sel, remark: e.target.value })} /></label></div>
        {sel.reviewed_by && <p className="note">Last marked by {sel.reviewed_by} on {ddmmyyyy(sel.reviewed_on)}</p>}
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button><button className="btn p" onClick={save}>Save</button></div></div></div>}</div>
  </>;
}

// ---------- SOD1 ----------
function Duties({ go }: Ctx) {
  const [from, setFrom] = useState(plus(-89)); const [to, setTo] = useState(today());
  const { data } = useLoad<any>(`/api/audit/duties?from=${from}&to=${to}`); const users: any[] = data?.users ?? []; const events: any[] = data?.events ?? [];
  const exp = () => csv('Duties Check', [['User', 'Role', 'Conflict or event', 'Date', 'Reference'], ...users.flatMap(u => u.conflicts.map((c: string) => [u.name, u.role, c, '', ''])), ...events.map(e => [e.user, '', e.kind, e.date, e.ref])]);
  return <>
    <div className="ph"><div><h1>Duties Check</h1><p>Segregation of duties: which users hold two powers that should be with different people, and what users actually did in the period (approved their own order, paid a party they created, changed their own entry after saving).</p></div>
      <div className="tools rp-bar"><DateInput className="in" aria-label="From" value={from} onChange={e => setFrom(e.target.value)} /><DateInput className="in" aria-label="To" value={to} onChange={e => setTo(e.target.value)} /><button className="btn p" onClick={exp} disabled={!data}>Export</button></div></div>
    <Tabs t="SOD1" go={go} />
    <div className="cd"><h2 data-sn="1">Users and Their Powers</h2><div className="tw"><table className="rp"><thead><tr><th>User</th><th>Role</th><th>Conflicting Powers</th></tr></thead>
      <tbody>{users.length ? users.map(u => <tr key={u.id}><td>{u.name}<small>{u.email}</small></td><td>{u.role}</td><td className="wr">{u.conflicts.length ? u.conflicts.map((c: string) => <small key={c} className="neg-t">{c}</small>) : <span className="pill ok">None</span>}</td></tr>)
        : <tr><td colSpan={3} className="empty">{data ? 'No users.' : 'Loading…'}</td></tr>}</tbody></table></div>
      {users.some(u => u.conflicts.length) ? <p className="note">Where one person must hold both powers (a small team), make sure a second person reviews: the events below and the Edit Log show what happened.</p> : null}</div>
    <div className="cd"><h2 data-sn="2">What Happened in the Period</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>User</th><th>Event</th><th>Reference</th></tr></thead>
      <tbody>{events.length ? events.map((e, i) => <tr key={i}><td>{ddmmyyyy(e.date)}</td><td>{e.user}</td><td>{e.kind}</td><td className="mono">{e.ref}</td></tr>)
        : <tr><td colSpan={4} className="empty">{data ? 'Nothing found in the period.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
  </>;
}

// ---------- AUQ1 ----------
function Queries({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/audit/queries'); const { data: s, reload: rs } = useLoad<any>('/api/audit/summary');
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [txt, setTxt] = useState(''); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); setF(null); setSel(null); setTxt(''); reload(); rs(); } catch (x: any) { setMsg(x.message); } };
  const exp = () => list && csv('Audit Queries', [['No.', 'Raised', 'By', 'Area', 'About', 'Query', 'Priority', 'With', 'Reply by', 'Status', 'Answer', 'Answered by', 'Closed'],
    ...list.map(q => [q.number, q.raised_on, q.raised_by, q.area, q.ref ?? '', q.query, q.priority, q.assigned_to ?? '', q.due_on ?? '', q.status, q.answer ?? '', q.answered_by ?? '', q.closed_on ?? ''])]);
  return <>
    <div className="ph"><div><h1>Audit Queries</h1><p>Questions from the internal or statutory auditor to the accounts team. The team answers here; the auditor closes the query or sends it back with a further question.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button><button className="btn p" onClick={() => { setMsg(''); setSel(null); setF({ area: '', ref: '', query: '', priority: 'normal', assigned_to: '', due_on: plus(7) }); }}>New Query</button></div></div>
    <Tabs t="AUQ1" go={go} />
    {s && <section className="kp"><div><small>Open Queries</small><b>{s.queries_open}</b></div><div><small>Past Reply Date</small><b>{s.queries_overdue}</b></div><div><small>Controls Not Tested in a Year</small><b>{s.controls_untested}</b></div></section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>No.</th><th>Area</th><th>Query</th><th>With</th><th>Reply By</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(q => <tr key={q.id} className="click" onClick={() => { setMsg(''); setF(null); setTxt(''); setSel(q); }}><td className="mono">{q.number}<small>{ddmmyyyy(q.raised_on)}</small></td><td>{q.area}{q.ref ? <small>{q.ref}</small> : null}</td>
        <td className="wr">{q.query.split('\n')[0]}{q.priority === 'high' ? <small className="neg-t">High priority</small> : null}</td><td>{q.assigned_to ?? ''}</td><td className={q.overdue ? 'neg-t' : ''}>{q.due_on ? ddmmyyyy(q.due_on) : ''}</td><td><Pill s={q.status} /></td></tr>)
        : <tr><td colSpan={6} className="empty">{list ? 'No audit queries. Raise one with New Query.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="1">New Query</h2><div className="fg">
        <label className="fld"><span>Area</span><input className="in" autoFocus list="ia-area" value={f.area} onChange={e => setF({ ...f, area: e.target.value })} /></label>
        <datalist id="ia-area">{['Payables', 'Receivables', 'Inventory', 'Fixed assets', 'Payroll', 'Statutory', 'Bank', 'Revenue'].map(a => <option key={a} value={a} />)}</datalist>
        <label className="fld"><span>About</span><input className="in" value={f.ref} placeholder="Entry no., bill or party" onChange={e => setF({ ...f, ref: e.target.value })} /></label>
        <label className="fld wide"><span>Query</span><textarea className="in" rows={3} value={f.query} onChange={e => setF({ ...f, query: e.target.value })} /></label>
        <label className="fld"><span>Priority</span><select className="in" value={f.priority} onChange={e => setF({ ...f, priority: e.target.value })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></label>
        <label className="fld"><span>With</span><input className="in" value={f.assigned_to} placeholder="Who should answer" onChange={e => setF({ ...f, assigned_to: e.target.value })} /></label>
        <label className="fld"><span>Reply By</span><DateInput className="in" value={f.due_on} onChange={e => setF({ ...f, due_on: e.target.value })} /></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={() => run(() => send('POST', '/api/audit/queries', f), 'Query raised')}>Raise Query</button></div></div></div>}
      {sel && <div className="col view"><div className="cd"><h2 data-sn="2">{sel.number} · {sel.area}</h2>
        <p className="note">Raised by {sel.raised_by} on {ddmmyyyy(sel.raised_on)}{sel.ref ? ` about ${sel.ref}` : ''}</p><p style={{ whiteSpace: 'pre-wrap' }}>{sel.query}</p>
        {sel.answer && <><h2 data-sn="3">Answer</h2><p style={{ whiteSpace: 'pre-wrap' }}>{sel.answer}</p>{sel.answered_by && <p className="note">{sel.answered_by}, {ddmmyyyy(sel.answered_on)}</p>}</>}
        {sel.status !== 'closed' && <div className="fg"><label className="fld wide"><span>{sel.status === 'open' ? 'Your Answer' : 'Further Question'}</span><textarea className="in" rows={3} autoFocus value={txt} onChange={e => setTxt(e.target.value)} /></label></div>}
        {sel.status === 'closed' && <div className="fg"><label className="fld wide"><span>Further Question</span><textarea className="in" rows={2} value={txt} onChange={e => setTxt(e.target.value)} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{sel.status !== 'open' && <button className="btn" onClick={() => run(() => send('POST', `/api/audit/queries/${sel.id}/reopen`, { query: txt }), 'Sent back with a further question')}>Send Back</button>}
          {sel.status === 'open' && <button className="btn" onClick={() => run(() => send('POST', `/api/audit/queries/${sel.id}/close`, { note: txt }), 'Query closed')}>Close Query</button>}
          <span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status === 'open' && <button className="btn p" onClick={() => run(() => send('POST', `/api/audit/queries/${sel.id}/answer`, { answer: txt }), 'Answer saved')}>Save Answer</button>}
          {sel.status === 'answered' && <button className="btn p" onClick={() => run(() => send('POST', `/api/audit/queries/${sel.id}/close`, {}), 'Query closed')}>Accept and Close</button>}</div></div></div>}</div>
  </>;
}
