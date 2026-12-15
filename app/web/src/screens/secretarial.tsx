// CS-01..02 Company secretarial: MTG1 Meetings and Minutes (directors, board/committee/general meetings, notice, quorum, minutes,
// year checks), REG1 Statutory Registers (members, charges, related-party contracts, loans and investments), MCA1 MCA Filings (calendar).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { MTG1: 'Meetings and Minutes', REG1: 'Statutory Registers', MCA1: 'MCA Filings' };
const KIND: Record<string, string> = { board: 'Board meeting', audit_committee: 'Audit Committee', nrc: 'Nomination and Remuneration Committee', csr_committee: 'CSR Committee', stakeholders_committee: 'Stakeholders Relationship Committee', agm: 'Annual General Meeting', egm: 'Extraordinary General Meeting' };
const ROLE: Record<string, string> = { director: 'Director', managing_director: 'Managing Director', whole_time_director: 'Whole-time Director', independent_director: 'Independent Director', nominee_director: 'Nominee Director', company_secretary: 'Company Secretary', cfo: 'CFO', ceo: 'CEO', manager: 'Manager' };
const AKIND: Record<string, string> = { board: 'Board resolution', ordinary: 'Ordinary resolution', special: 'Special resolution', noting: 'For noting' };
const RES: Record<string, string> = { passed: 'Passed', deferred: 'Deferred', withdrawn: 'Withdrawn', not_passed: 'Not passed' };
const STATE: Record<string, [string, string]> = { planned: ['Planned', 'warn'], held: ['Held', 'ok'], cancelled: ['Cancelled', 'mute'], signed: ['Minutes signed', 'ok'],
  done: ['Filed', 'ok'], late: ['Filed late', 'warn'], overdue: ['Overdue', 'bad'], due: ['Due soon', 'warn'], upcoming: ['Upcoming', 'mute'], check: ['File if dues', 'warn'] };
const REG: Record<string, string> = { members: 'Members (MGT-1)', charges: 'Charges (CHG-7)', contracts: 'Related-party Contracts (MBP-4)', loans: 'Loans, Guarantees, Investments (MBP-2)' };
const today = () => new Date().toLocaleDateString('en-CA');
const fyOf = (d: string) => { const y = +d.slice(0, 4) - (d.slice(5) < '04-01' ? 1 : 0); return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };
const Tabs = ({ t, go }: { t: string; go: (k: string) => void }) => <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>;

export function SecretarialScreens(c: Ctx) {
  const t = c.tab && TABS[c.tab] ? c.tab : 'MTG1';
  const { data: s } = useLoad<any>('/api/cs/summary');
  return <div>
    <div className="path">Finance › Secretarial › <b>{TABS[t]}</b></div>
    {s && !s.applies ? <><div className="ph"><div><h1>{TABS[t]}</h1></div></div><Tabs t={t} go={c.go} /><div className="cd"><p className="empty">Secretarial records are kept for companies and LLPs. Set the constitution in Company Profile if this business is one.</p></div></>
      : <>{t === 'MTG1' && <Meetings {...c} />}{t === 'REG1' && <Registers {...c} />}{t === 'MCA1' && <Filings {...c} />}</>}
  </div>;
}
function Summary() {
  const { data: s } = useLoad<any>('/api/cs/summary'); if (!s?.applies) return null;
  return <section className="kp">{[['Directors', s.directors], ['Board Meetings This Year', s.board_meetings], ['Minutes Not Signed', s.unsigned], ['Filings Overdue / Due in 30 Days', `${s.overdue} / ${s.due}`]]
    .map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>;
}

// PRN-13: what Print gives for a meeting: the notice (planned) or the minutes (held), as Secretarial Standards SS-1 and SS-2 lay them out.
const BODY: Record<string, string> = { board: 'Board of Directors', agm: 'Annual General Meeting of the Members', egm: 'Extraordinary General Meeting of the Members' };
const coAddr = (a: any) => !a ? '' : typeof a === 'string' ? a : [a.line1, a.line2, a.city, a.pin].filter(Boolean).join(', ');
function MeetingDoc({ m, co, dirs }: { m: any; co: any; dirs: any[] }) {
  const gen = ['agm', 'egm'].includes(m.kind); const of = gen ? (BODY[m.kind] ?? KIND[m.kind]) : m.kind === 'board' ? 'the Board of Directors' : `the ${KIND[m.kind]}`;
  const when = `${ddmmyyyy(m.date)}${m.time ? ` at ${m.time}` : ''}`; const where = m.mode === 'video' ? 'through video conferencing' : `at ${m.venue || 'the registered office'}${m.mode === 'hybrid' ? ' (video conferencing also available)' : ''}`;
  const head = <div className="cs-head"><b className="inv-co">{co?.legal_name || co?.name}</b>{co?.cin && <div>CIN {co.cin}</div>}{coAddr(co?.address) && <div>Registered office: {coAddr(co?.address)}</div>}</div>;
  const sec = dirs.find(z => z.role === 'company_secretary' && !z.ceased_on);
  if (m.status !== 'held') return <div className="cs-doc">{head}
    <h3>Notice of Meeting {m.number}</h3>
    <p>Notice is given that a meeting of {gen ? 'the Members' : of} of {co?.legal_name || co?.name} will be held on {when} {where}, to transact the following business:</p>
    <ol>{m.agenda.map((a: any, i: number) => <li key={i}>{a.item}{a.kind !== 'board' && a.kind !== 'noting' ? ` (${AKIND[a.kind]})` : ''}</li>)}</ol>
    {m.status === 'cancelled' && <p><b>This meeting was cancelled{m.cancel_reason ? `: ${m.cancel_reason}` : ''}.</b></p>}
    <div className="cs-sign"><div>By order of the Board<br />For {co?.legal_name || co?.name}<br /><br /><br />{sec ? <>{sec.name}<br />Company Secretary</> : 'Director'}</div><div>Date: {m.notice_on ? ddmmyyyy(m.notice_on) : ''}<br />Place: {co?.address?.city ?? ''}</div></div></div>;
  const present = (m.attendance ?? []).filter((a: any) => a.present), absent = (m.attendance ?? []).filter((a: any) => !a.present);
  return <div className="cs-doc">{head}
    <h3>Minutes of the meeting {m.number} of {of} held on {when} {where}</h3>
    {gen ? <p><b>Members present:</b> {m.members_present}</p> : <><p><b>Present:</b> {present.map((a: any) => `${a.name}${a.mode === 'video' ? ' (by video)' : ''}`).join(', ')}</p>{absent.length ? <p><b>Leave of absence:</b> {absent.map((a: any) => a.name).join(', ')}</p> : null}</>}
    <p><b>Chairperson:</b> {m.chair}. The quorum was present throughout.</p>
    <table className="rp"><thead><tr><th>#</th><th>Business</th><th>Kind</th><th>Result</th></tr></thead><tbody>{m.agenda.map((a: any, i: number) => <tr key={i}><td>{i + 1}</td><td>{a.item}</td><td>{AKIND[a.kind]}</td><td>{a.result ? RES[a.result] : ''}</td></tr>)}</tbody></table>
    {m.minutes ? <div className="letter">{m.minutes}</div> : <p><b>Draft: minutes not written yet.</b></p>}
    <div className="cs-sign"><div>{m.minutes_signed_on ? 'Chairperson' : 'Draft minutes, not signed'}<br /><br /><br />{m.chair}</div><div>Date: {m.minutes_signed_on ? ddmmyyyy(m.minutes_signed_on) : ''}<br />Place: {co?.address?.city ?? ''}</div></div></div>;
}

// ---------- MTG1 ----------
function Meetings({ go, toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/cs/meetings'); const { data: dirs, reload: reloadD } = useLoad<any[]>('/api/cs/directors');
  const { data: co } = useLoad<any>('/api/company/profile');
  const [fy, setFy] = useState(fyOf(today())); const { data: ck, reload: reloadC } = useLoad<any>('/api/cs/checks?fy=' + fy);
  const [f, setF] = useState<any>(null); const [sel, setSel] = useState<any>(null); const [d, setD] = useState<any>(null); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string) => { setMsg(''); try { const r = await fn(); toast(m(r)); setF(null); setSel(null); setD(null); reload(); reloadD(); reloadC(); } catch (e: any) { setMsg(e.message); } };
  const open = (m: any) => { setMsg(''); setF(null); setD(null); setSel(m); setX({ present: (m.attendance ?? []).filter((a: any) => a.present).map((a: any) => a.director_id), chair: m.chair ?? '', minutes: m.minutes ?? '', members_present: m.members_present ?? '', results: Object.fromEntries(m.agenda.map((a: any, i: number) => [i, a.result ?? (a.kind === 'noting' ? '' : 'passed')])), signed_on: today(), reason: '' }); };
  const inOffice = (on: string) => (dirs ?? []).filter(z => z.din && z.appointed_on <= on && (!z.ceased_on || z.ceased_on >= on));
  const exp = () => list && csv('Meetings', [['Number', 'Kind', 'Date', 'Notice', 'Chair', 'Present', 'Status', 'Minutes Signed', 'Flags'], ...list.map(m => [m.number, KIND[m.kind], m.date, m.notice_on, m.chair, (m.attendance ?? []).filter((a: any) => a.present).length || m.members_present, m.status, m.minutes_signed_on, m.flags.join('; ')])]);
  const A = (i: number, k: string, v: any) => setF({ ...f, agenda: f.agenda.map((a: any, j: number) => j === i ? { ...a, [k]: v } : a) });
  return <>
    <div className="ph"><div><h1>Meetings and Minutes</h1><p>Board, committee and general meetings: notice sent, who attended and the quorum, what was resolved, and minutes signed within 30 days. The checks below follow the Companies Act: four board meetings a year with no gap over 120 days, and the AGM by 30 September.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={() => { setMsg(''); setSel(null); setF(null); setD({ name: '', din: '', pan: '', role: 'director', email: '', appointed_on: today(), ceased_on: '', kyc_fy: '' }); }}>New Director</button><button className="btn" onClick={exp} disabled={!list}>Export</button>
        <button className="btn p" onClick={() => { setMsg(''); setSel(null); setD(null); setF({ kind: 'board', date: today(), time: '11:00', venue: '', mode: 'physical', notice_on: today(), short_notice: false, agenda: [{ item: 'Confirm minutes of the last meeting', kind: 'noting' }, { item: '', kind: 'board' }] }); }}>New Meeting</button></div></div>
    <Tabs t="MTG1" go={go} /><Summary />
    <div className="ent"><div className="col view">
      <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Meeting</th><th>Date</th><th>Notice</th><th>Attendance</th><th>Minutes</th><th>Status</th></tr></thead>
        <tbody>{list?.length ? list.map(m => <tr key={m.id} className="click" onClick={() => open(m)}><td className="mono">{m.number}<small>{KIND[m.kind]}</small></td><td>{ddmmyyyy(m.date)}{m.time ? <small>{m.time}{m.mode !== 'physical' ? `, ${m.mode}` : ''}</small> : null}</td>
          <td>{m.notice_on ? ddmmyyyy(m.notice_on) : ''}{m.short_notice ? <small>shorter notice agreed</small> : null}</td>
          <td>{m.status === 'held' ? (m.members_present != null ? `${m.members_present} members` : `${m.attendance.filter((a: any) => a.present).length} of ${m.attendance.length}`) : ''}</td>
          <td>{m.minutes_signed_on ? ddmmyyyy(m.minutes_signed_on) : m.status === 'held' ? 'Not signed' : ''}{m.flags.length ? <small className="neg-t">{m.flags.join('; ')}</small> : null}</td><td><Pill s={m.minutes_signed_on ? 'signed' : m.status} /></td></tr>)
          : <tr><td colSpan={6} className="empty">{list ? 'No meetings yet. Add directors first, then plan one with New Meeting.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="1">Directors and Key Managerial Personnel</h2><div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Role</th><th>DIN</th><th>Appointed</th><th>Ceased</th><th>DIR-3 KYC</th></tr></thead>
        <tbody>{dirs?.length ? dirs.map(z => <tr key={z.id} className="click" onClick={() => { setMsg(''); setSel(null); setF(null); setD({ ...z, din: z.din ?? '', pan: z.pan ?? '', email: z.email ?? '', ceased_on: z.ceased_on ?? '', kyc_fy: z.kyc_fy ?? '' }); }}>
          <td>{z.name}</td><td>{ROLE[z.role]}</td><td className="mono">{z.din ?? ''}</td><td>{ddmmyyyy(z.appointed_on)}</td><td>{z.ceased_on ? ddmmyyyy(z.ceased_on) : ''}</td><td>{z.kyc_fy ? `FY ${z.kyc_fy}` : z.din ? 'Not entered' : ''}</td></tr>)
          : <tr><td colSpan={6} className="empty">{dirs ? 'No directors entered.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="2">Checks for FY <select className="in" aria-label="Year" value={fy} onChange={e => setFy(e.target.value)}>{[0, 1, 2].map(k => { const y = +fyOf(today()).slice(0, 4) - k; const v = `${y}-${String((y + 1) % 100).padStart(2, '0')}`; return <option key={v} value={v}>{v}</option>; })}</select></h2>
        <div className="tw"><table className="rp"><tbody>{(ck?.checks ?? []).map((c: any, i: number) => <tr key={i}><td className="wr">{c.text}</td><td><span className={'pill ' + (c.ok ? 'ok' : 'bad')}>{c.ok ? 'In order' : 'Needs action'}</span></td></tr>)}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd print-solo cs-print"><MeetingDoc m={sel} co={co} dirs={dirs ?? []} /><h2 data-sn="3">{sel.number} · {KIND[sel.kind]}</h2>
        <p className="note">{ddmmyyyy(sel.date)}{sel.time ? ` at ${sel.time}` : ''}{sel.venue ? `, ${sel.venue}` : ''}{sel.mode !== 'physical' ? ` (${sel.mode})` : ''}. Notice {sel.notice_on ? ddmmyyyy(sel.notice_on) : 'not entered'}{sel.short_notice ? ', shorter notice agreed' : ''}.{sel.cancel_reason ? ` Cancelled: ${sel.cancel_reason}.` : ''}</p>
        <div className="tw"><table className="rp"><thead><tr><th>#</th><th>Agenda Item</th><th>Kind</th><th>Result</th></tr></thead><tbody>{sel.agenda.map((a: any, i: number) => <tr key={i}><td>{i + 1}</td><td className="wr">{a.item}{a.mgt14 ? <small>MGT-14 to file</small> : null}</td><td>{AKIND[a.kind]}</td>
          <td>{sel.status === 'planned' && a.kind !== 'noting' ? <select className="in" aria-label={'result ' + (i + 1)} value={x.results?.[i] ?? 'passed'} onChange={e => setX({ ...x, results: { ...x.results, [i]: e.target.value } })}>{Object.entries(RES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select> : a.result ? RES[a.result] : ''}</td></tr>)}</tbody></table></div>
        {sel.status === 'planned' && <><h2 data-sn="4">Attendance</h2>{['agm', 'egm'].includes(sel.kind)
          ? <div className="fg"><label className="fld"><span>Members Present</span><input className="in" autoFocus value={x.members_present} onChange={e => setX({ ...x, members_present: e.target.value })} /></label></div>
          : <div className="fg">{inOffice(sel.date).map(z => <label key={z.id} className="fld"><span>{z.name}</span><select className="in" value={x.present.includes(z.id) ? 'y' : 'n'} onChange={e => setX({ ...x, present: e.target.value === 'y' ? [...x.present, z.id] : x.present.filter((p: string) => p !== z.id) })}><option value="y">Present</option><option value="n">Leave of absence</option></select></label>)}</div>}
          <div className="fg"><label className="fld"><span>Chairperson</span><input className="in" value={x.chair} list="cs-dirs" onChange={e => setX({ ...x, chair: e.target.value })} /></label>
            <label className="fld wide"><span>Reason (to cancel)</span><input className="in" value={x.reason} onChange={e => setX({ ...x, reason: e.target.value })} /></label></div>
          <datalist id="cs-dirs">{(dirs ?? []).map(z => <option key={z.id} value={z.name} />)}</datalist></>}
        {sel.status === 'held' && <><h2 data-sn="5">Minutes</h2>{sel.attendance?.length ? <p className="note">Present: {sel.attendance.filter((a: any) => a.present).map((a: any) => a.name).join(', ')}. Chair: {sel.chair}.</p> : <p className="note">{sel.members_present} members present. Chair: {sel.chair}.</p>}
          {sel.minutes_signed_on ? <p className="note" style={{ whiteSpace: 'pre-wrap' }}>{sel.minutes}</p>
            : <div className="fg"><label className="fld wide"><span>Minutes</span><textarea className="in" rows={6} autoFocus value={x.minutes} onChange={e => setX({ ...x, minutes: e.target.value })} /></label>
              <label className="fld"><span>Signed On</span><DateInput className="in" value={x.signed_on} onChange={e => setX({ ...x, signed_on: e.target.value })} /></label></div>}
          {sel.minutes_signed_on && <p className="note">Signed {ddmmyyyy(sel.minutes_signed_on)}.</p>}</>}
        {sel.flags.length ? <ul className="errs">{sel.flags.map((z: string) => <li key={z}>{z}</li>)}</ul> : null}
        <Err msg={msg} />
        <div className="foot">{sel.status === 'planned' && <button className="btn" onClick={() => run(() => send('POST', `/api/cs/meetings/${sel.id}/cancel`, { reason: x.reason }), () => `${sel.number} cancelled`)}>Cancel Meeting</button>}
          {sel.status === 'held' && !sel.minutes_signed_on && <button className="btn" onClick={() => run(() => send('PUT', `/api/cs/meetings/${sel.id}`, { minutes: x.minutes }), () => 'Draft minutes saved')}>Save Draft</button>}
          <button className="btn" onClick={() => window.print()}>Print</button><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.status === 'planned' && <button className="btn p" onClick={() => run(() => send('POST', `/api/cs/meetings/${sel.id}/held`, { present: x.present, chair: x.chair, members_present: x.members_present, results: Object.fromEntries(Object.entries(x.results).filter(([, v]) => v)) }), r => `Held: ${r.present} present, quorum ${r.quorum}`)}>Mark Held</button>}
          {sel.status === 'held' && !sel.minutes_signed_on && <button className="btn p" onClick={() => run(() => send('POST', `/api/cs/meetings/${sel.id}/sign`, { minutes: x.minutes, signed_on: x.signed_on }), r => r.late ? `Signed ${r.days} days after the meeting (over 30)` : 'Minutes signed')}>Sign Minutes</button>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="6">New Meeting</h2><div className="fg">
        <label className="fld"><span>Kind</span><select className="in" autoFocus value={f.kind} onChange={e => setF({ ...f, kind: e.target.value, agenda: ['agm', 'egm'].includes(e.target.value) ? f.agenda.map((a: any) => a.kind === 'board' ? { ...a, kind: 'ordinary' } : a) : f.agenda })}>{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
        <label className="fld"><span>Time</span><input className="in" value={f.time} onChange={e => setF({ ...f, time: e.target.value })} /></label>
        <label className="fld"><span>Mode</span><select className="in" value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}><option value="physical">In person</option><option value="video">Video conference</option><option value="hybrid">Hybrid</option></select></label>
        <label className="fld wide"><span>Venue</span><input className="in" value={f.venue} onChange={e => setF({ ...f, venue: e.target.value })} /></label>
        <label className="fld"><span>Notice Sent On</span><DateInput className="in" value={f.notice_on} onChange={e => setF({ ...f, notice_on: e.target.value })} /></label>
        <label className="fld"><span>Shorter Notice Agreed</span><select className="in" value={f.short_notice ? 'y' : 'n'} onChange={e => setF({ ...f, short_notice: e.target.value === 'y' })}><option value="n">No</option><option value="y">Yes</option></select></label></div>
        <p className="note">{['agm', 'egm'].includes(f.kind) ? 'General meetings need 21 clear days\' notice (the day of notice and the meeting day are not counted).' : 'Board and committee meetings need seven days\' notice.'}</p>
        <h2 data-sn="7">Agenda</h2><div className="tw"><table className="rp grid"><thead><tr><th>Item</th><th>Kind</th><th>Files MGT-14</th><th>Appoints Auditor</th></tr></thead><tbody>{f.agenda.map((a: any, i: number) => <tr key={i}>
          <td><input className="in" aria-label={'item ' + (i + 1)} value={a.item} onChange={e => A(i, 'item', e.target.value)} /></td>
          <td><select className="in" aria-label={'kind ' + (i + 1)} value={a.kind} onChange={e => A(i, 'kind', e.target.value)}>{Object.entries(AKIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td>
          <td><select className="in" aria-label={'mgt14 ' + (i + 1)} value={a.kind === 'special' || a.mgt14 ? 'y' : 'n'} disabled={a.kind === 'special'} onChange={e => A(i, 'mgt14', e.target.value === 'y')}><option value="n">No</option><option value="y">Yes</option></select></td>
          <td><select className="in" aria-label={'auditor ' + (i + 1)} value={a.auditor ? 'y' : 'n'} onChange={e => A(i, 'auditor', e.target.value === 'y')}><option value="n">No</option><option value="y">Yes</option></select></td></tr>)}</tbody></table></div>
        <Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => setF({ ...f, agenda: [...f.agenda, { item: '', kind: ['agm', 'egm'].includes(f.kind) ? 'ordinary' : 'board' }] })}>Add Item</button><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button>
          <button className="btn p" onClick={() => run(() => send('POST', '/api/cs/meetings', f), r => `${r.number} planned${r.flags.length ? ': ' + r.flags.join('; ') : ''}`)}>Save Meeting</button></div></div></div>}
      {d && <div className="col view"><div className="cd"><h2 data-sn="8">{d.id ? d.name : 'New Director'}</h2><div className="fg">
        <label className="fld"><span>Name</span><input className="in" autoFocus value={d.name} onChange={e => setD({ ...d, name: e.target.value })} /></label>
        <label className="fld"><span>Role</span><select className="in" value={d.role} onChange={e => setD({ ...d, role: e.target.value })}>{Object.entries(ROLE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="fld"><span>DIN</span><input className="in" value={d.din} placeholder="8 digits" onChange={e => setD({ ...d, din: e.target.value })} /></label>
        <label className="fld"><span>PAN</span><input className="in" value={d.pan} onChange={e => setD({ ...d, pan: e.target.value })} /></label>
        <label className="fld"><span>E-mail</span><input className="in" value={d.email} onChange={e => setD({ ...d, email: e.target.value })} /></label>
        <label className="fld"><span>Appointed On</span><DateInput className="in" value={d.appointed_on} onChange={e => setD({ ...d, appointed_on: e.target.value })} /></label>
        <label className="fld"><span>Ceased On</span><DateInput className="in" value={d.ceased_on} onChange={e => setD({ ...d, ceased_on: e.target.value })} /></label>
        <label className="fld"><span>Last DIR-3 KYC for FY</span><input className="in" value={d.kyc_fy} placeholder="2024-25" onChange={e => setD({ ...d, kyc_fy: e.target.value })} /></label></div>
        <p className="note">DIR-3 KYC is filed once every three financial years, by 30 June. A change of mobile, e-mail or address must be filed within 30 days.</p>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setD(null)}>Close</button>
          <button className="btn p" onClick={() => run(() => d.id ? send('PUT', `/api/cs/directors/${d.id}`, d) : send('POST', '/api/cs/directors', d), () => `${d.name} saved`)}>Save Director</button></div></div></div>}
    </div></>;
}

// ---------- REG1 ----------
const COLS: Record<string, [string, (r: any) => any, boolean?][]> = {
  members: [['Folio', r => r.data.folio ?? ''], ['Member', r => r.party], ['Class', r => r.data.class], ['Shares', r => r.data.shares, true], ['Nominal ₹', r => r.data.nominal, true], ['PAN', r => r.data.pan ?? '']],
  charges: [['Charge Holder', r => r.party], ['Kind', r => r.data.kind], ['Charge ID', r => r.data.charge_id ?? ''], ['Assets', r => r.data.assets ?? ''], ['Amount', r => amt(r.data.amount), true]],
  contracts: [['Party', r => r.party], ['Relation', r => r.data.relation ?? ''], ['Nature', r => r.data.nature], ['Value', r => amt(r.data.value), true], ['Approved', r => r.data.approved_on ? ddmmyyyy(r.data.approved_on) : ''], ['Arm\'s Length', r => r.data.arm_length ? 'Yes' : 'No']],
  loans: [['Party', r => r.party], ['Kind', r => r.data.kind], ['Amount', r => amt(r.data.amount), true], ['Rate %', r => r.data.rate ?? '', true], ['Purpose', r => r.data.purpose ?? ''], ['Resolution', r => r.data.resolution ?? '']] };
const FIELDS: Record<string, [string, string][]> = { members: [['folio', 'Folio'], ['shares', 'Shares'], ['class', 'Class'], ['nominal', 'Nominal Value ₹'], ['pan', 'PAN'], ['address', 'Address']],
  charges: [['amount', 'Amount Secured'], ['kind', 'Kind'], ['charge_id', 'Charge ID (MCA)'], ['assets', 'Assets Charged']],
  contracts: [['nature', 'Nature of Contract'], ['relation', 'Relation'], ['value', 'Value'], ['approved_on', 'Board Approval Date (YYYY-MM-DD)']],
  loans: [['amount', 'Amount'], ['purpose', 'Purpose'], ['rate', 'Rate %'], ['resolution', 'Resolution Reference']] };
function Registers({ go, toast }: Ctx) {
  const [kind, setKind] = useState('members'); const { data: r, reload } = useLoad<any>('/api/cs/registers?kind=' + kind);
  const [f, setF] = useState<any>(null); const [msg, setMsg] = useState('');
  const save = async () => { setMsg(''); try { if (f.id) await send('PUT', `/api/cs/registers/${f.id}`, f); else await send('POST', '/api/cs/registers', { ...f, kind }); toast(`${f.party} saved`); setF(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const cols = COLS[kind]; const exp = () => r && csv(r.title, [[...cols.map(c => c[0]), 'Entry', 'Ended'], ...r.rows.map((x: any) => [...cols.map(c => c[1](x)), x.entry_on, x.ended_on ?? ''])]);
  const blank = () => ({ entry_on: today(), party: '', ended_on: '', note: '', data: kind === 'loans' ? { kind: 'loan' } : kind === 'charges' ? { kind: 'Hypothecation' } : kind === 'members' ? { class: 'Equity', nominal: 10 } : {} });
  return <>
    <div className="ph"><div><h1>Statutory Registers</h1><p>Registers the Companies Act asks the company to keep at its registered office. Charges entered here also drive CHG-1 and CHG-4 on the MCA calendar.</p></div>
      <div className="tools rp-bar"><select className="in" aria-label="Register" value={kind} onChange={e => { setKind(e.target.value); setF(null); }}>{Object.entries(REG).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!r}>Export</button><button className="btn" onClick={() => window.print()}>Print</button><button className="btn p" onClick={() => { setMsg(''); setF(blank()); }}>New Entry</button></div></div>
    <Tabs t="REG1" go={go} />
    <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">{r?.title ?? REG[kind]}</h2>
      {r && <p className="note">{kind === 'members' ? `${r.totals.holders} members holding ${r.totals.shares} shares.` : kind === 'charges' ? `${r.totals.open} charges open, ₹${amt(r.totals.amount)} secured.` : `${r.totals.entries} entries.`}</p>}
      <div className="tw"><table className="rp"><thead><tr><th>Entry</th>{cols.map(c => <th key={c[0]} className={c[2] ? 'num' : ''}>{c[0]}</th>)}<th>Ended</th></tr></thead>
        <tbody>{r?.rows?.length ? r.rows.map((x: any) => <tr key={x.id} className="click" onClick={() => { setMsg(''); setF({ ...x, ended_on: x.ended_on ?? '', note: x.note ?? '' }); }}><td>{ddmmyyyy(x.entry_on)}</td>{cols.map(c => <td key={c[0]} className={c[2] ? 'num' : 'wr'}>{c[1](x)}</td>)}<td>{x.ended_on ? ddmmyyyy(x.ended_on) : ''}</td></tr>)
          : <tr><td colSpan={cols.length + 2} className="empty">{r ? 'Nothing entered in this register.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {f && <div className="col view"><div className="cd"><h2 data-sn="2">{f.id ? f.party : 'New Entry'}</h2><div className="fg">
        <label className="fld"><span>{kind === 'members' ? 'Member' : kind === 'charges' ? 'Charge Holder' : 'Party'}</span><input className="in" autoFocus value={f.party} onChange={e => setF({ ...f, party: e.target.value })} /></label>
        <label className="fld"><span>{kind === 'charges' ? 'Created On' : 'Entry Date'}</span><DateInput className="in" value={f.entry_on} onChange={e => setF({ ...f, entry_on: e.target.value })} /></label>
        {kind === 'loans' && <label className="fld"><span>Kind</span><select className="in" value={f.data.kind} onChange={e => setF({ ...f, data: { ...f.data, kind: e.target.value } })}>{['loan', 'guarantee', 'security', 'investment'].map(k => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></label>}
        {FIELDS[kind].map(([k, n]) => <label key={k} className={'fld' + (['address', 'assets', 'nature', 'purpose'].includes(k) ? ' wide' : '')}><span>{n}</span><input className="in" value={f.data[k] ?? ''} onChange={e => setF({ ...f, data: { ...f.data, [k]: e.target.value } })} /></label>)}
        {kind === 'contracts' && <label className="fld"><span>Arm's Length</span><select className="in" value={f.data.arm_length ? 'y' : 'n'} onChange={e => setF({ ...f, data: { ...f.data, arm_length: e.target.value === 'y' } })}><option value="n">No</option><option value="y">Yes</option></select></label>}
        <label className="fld"><span>{kind === 'members' ? 'Ceased On (Transfer)' : kind === 'charges' ? 'Satisfied On' : 'Ended On'}</span><DateInput className="in" value={f.ended_on} onChange={e => setF({ ...f, ended_on: e.target.value })} /></label>
        <label className="fld wide"><span>Note</span><input className="in" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
        <Err msg={msg} />
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button><button className="btn p" onClick={save}>Save Entry</button></div></div></div>}
    </div></>;
}

// ---------- MCA1 ----------
function Filings({ go, toast }: Ctx) {
  const cur = (() => { const d = new Date(); d.setMonth(d.getMonth() - 9); return fyOf(d.toLocaleDateString('en-CA')); })(); const [fy, setFy] = useState(cur);
  const { data: cal, reload } = useLoad<any>('/api/cs/calendar?fy=' + fy);
  const [sel, setSel] = useState<any>(null); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: string) => { setMsg(''); try { await fn(); toast(m); setSel(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => cal && csv('MCA Filings ' + fy, [['Form', 'What', 'Due', 'Basis', 'State', 'Filed On', 'SRN'], ...cal.items.map((i: any) => [i.form, i.what, i.due_on, i.basis, STATE[i.state]?.[0], i.filed?.filed_on ?? '', i.filed?.srn ?? ''])]);
  return <>
    <div className="ph"><div><h1>MCA Filings</h1><p>The year's filings worked out from your own records: AGM date, auditor appointment, directors joining or leaving, charges and resolutions that need MGT-14. Record each filing with its SRN once it is done on the MCA portal.</p></div>
      <div className="tools rp-bar"><select className="in" aria-label="Year" value={fy} onChange={e => { setFy(e.target.value); setSel(null); }}>{[1, 0, -1, -2].map(k => { const y = +cur.slice(0, 4) + k; const v = `${y}-${String((y + 1) % 100).padStart(2, '0')}`; return <option key={v} value={v}>FY {v}</option>; })}</select>
        <button className="btn" onClick={exp} disabled={!cal}>Export</button></div></div>
    <Tabs t="MCA1" go={go} /><Summary />
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Form</th><th>For</th><th>Due</th><th>Filed</th><th>State</th></tr></thead>
      <tbody>{cal?.items?.length ? cal.items.map((i: any) => <tr key={i.key} className="click" onClick={() => { setMsg(''); setSel(i); setX({ filed_on: i.filed?.filed_on ?? today(), srn: i.filed?.srn ?? '', fee: i.filed?.fee ?? '', note: i.filed?.note ?? '' }); }}>
        <td className="mono">{i.form}</td><td className="wr">{i.what}<small>{i.basis}</small></td><td>{ddmmyyyy(i.due_on)}</td><td>{i.filed ? <>{ddmmyyyy(i.filed.filed_on)}<small className="mono">{i.filed.srn ?? ''}</small></> : ''}</td><td><Pill s={i.state} /></td></tr>)
        : <tr><td colSpan={5} className="empty">{cal ? 'Nothing due for this year.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.form} · {sel.what}</h2><p className="note">Due {ddmmyyyy(sel.due_on)}. {sel.basis}.</p>
        {sel.form === 'AGM' ? <p className="note">Mark the AGM held in Meetings and Minutes; it shows here as done.</p> : <div className="fg">
          <label className="fld"><span>Filed On</span><DateInput className="in" autoFocus value={x.filed_on} onChange={e => setX({ ...x, filed_on: e.target.value })} /></label>
          <label className="fld"><span>SRN</span><input className="in" value={x.srn} onChange={e => setX({ ...x, srn: e.target.value })} /></label>
          <label className="fld"><span>Fee Paid ₹</span><input className="in" value={x.fee} onChange={e => setX({ ...x, fee: e.target.value })} /></label>
          <label className="fld wide"><span>Note</span><input className="in" value={x.note} onChange={e => setX({ ...x, note: e.target.value })} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{sel.filing_id && <button className="btn" onClick={() => run(() => send('DELETE', `/api/cs/filings/${sel.filing_id}`), 'Filing removed')}>Remove Filing</button>}<span className="r"></span><button className="btn" onClick={() => setSel(null)}>Close</button>
          {sel.form === 'AGM' ? <button className="btn p" onClick={() => go('MTG1')}>Meetings</button> : <button className="btn p" onClick={() => run(() => send('POST', '/api/cs/filings', { key: sel.key, form: sel.form, due_on: sel.due_on, ...x }), `${sel.form} recorded`)}>Record Filing</button>}</div></div></div>}
    </div></>;
}
