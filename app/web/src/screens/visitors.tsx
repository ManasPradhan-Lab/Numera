// VR01 Visitor Register and GK01 Gate Kiosk (DSK-01): visitors, vehicles and goods at the gate, passes, check out.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const TABS: Record<string, string> = { VR01: 'Visitor Register', GK01: 'Gate Kiosk' };
const KIND: Record<string, string> = { visitor: 'Visitor', vehicle: 'Vehicle', material_in: 'Goods in', material_out: 'Goods out' };
const IDT: Record<string, string> = { aadhaar: 'Aadhaar', pan: 'PAN', driving: 'Driving licence', voter: 'Voter ID', passport: 'Passport', company: 'Company ID', other: 'Other' };
const ST: Record<string, [string, string]> = { expected: ['Expected', 'info'], in: ['Inside', 'warn'], out: ['Left', 'ok'], cancelled: ['Cancelled', ''] };
const tm = (s: string | null) => s ? s.slice(11, 16) : '';
const blank = () => ({ kind: 'visitor', name: '', phone: '', from_company: '', purpose: '', host_user_id: '', host_name: '', people: 1, id_type: '', id_no: '', vehicle_no: '', carrying: '', doc_ref: '', expected_on: '' });

export function Visitors({ tab, go, toast, company }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'VR01';
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA')); const [st, setSt] = useState('');
  const { data: r, err, reload } = useLoad<any>(t === 'VR01' ? `/api/visitors?date=${date}${st ? '&status=' + st : ''}` : null);
  const { data: hosts } = useLoad<any[]>('/api/visitors/hosts');
  const [f, setF] = useState<any>(blank()); const [msg, setMsg] = useState(''); const [pass, setPass] = useState<any>(null); const [outNo, setOutNo] = useState(''); const [form, setForm] = useState(false);
  const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const lookup = async () => { if (f.phone.replace(/\D/g, '').length < 10 || f.name) return; try { const x = await send('GET', `/api/visitors/find?phone=${encodeURIComponent(f.phone)}`); if (x) setF({ ...f, ...x, host_user_id: x.host_user_id ?? '', id_no: '' }); } catch { /* new visitor */ } };
  const save = async (expect = false) => {
    setMsg(''); try { const g = await send('POST', '/api/visitors', { ...f, host_user_id: f.host_user_id || null, expect, expected_on: expect ? f.expected_on : null });
      setF(blank()); setForm(false); if (g.status === 'in') { setPass(g); toast(`${g.name} checked in · pass ${g.pass_no}`); } else toast(`${g.name} expected on ${ddmmyyyy(g.expected_on)}`); reload(); } catch (e: any) { setMsg(e.message); }
  };
  const out = async (key: string) => { try { const g = await send('POST', '/api/visitors/out', { pass_no: key }); toast(`${g.name} checked out at ${tm(g.out_at)}`); setOutNo(''); reload(); } catch (e: any) { toast(e.message); } };
  const arrive = async (id: string) => { try { const g = await send('POST', `/api/visitors/${id}/in`, {}); setPass(g); toast(`${g.name} checked in · pass ${g.pass_no}`); reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => { if (r) csv('Visitor register', [['Pass', 'Kind', 'Name', 'Phone', 'From', 'Purpose', 'To meet', 'People', 'ID', 'Vehicle', 'Carrying', 'In', 'Out', 'Status'],
    ...r.rows.map((x: any) => [x.pass_no, KIND[x.kind], x.name, x.phone ?? '', x.from_company ?? '', x.purpose ?? '', x.host ?? '', x.people, x.id_type ? `${IDT[x.id_type]} …${x.id_last4 ?? ''}` : '', x.vehicle_no ?? '', x.carrying ?? '', x.in_at ?? '', x.out_at ?? '', ST[x.status][0]])]); };

  const entry = <div className="cd"><h2 data-sn="1">{t === 'GK01' ? 'Check In' : 'New Gate Entry'}</h2><div className={t === 'GK01' ? 'fg gk' : 'fg'}>
    <label className="fld"><span>Entry</span><select className="in" value={f.kind} onChange={e => set('kind', e.target.value)}>{Object.entries(KIND).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
    <label className="fld"><span>Mobile</span><input className="in" inputMode="tel" value={f.phone} onChange={e => set('phone', e.target.value)} onBlur={lookup} /></label>
    <label className="fld"><span>Name</span><input className="in" value={f.name} onChange={e => set('name', e.target.value)} /></label>
    <label className="fld"><span>From (company)</span><input className="in" value={f.from_company ?? ''} onChange={e => set('from_company', e.target.value)} /></label>
    <label className="fld"><span>Purpose</span><input className="in" value={f.purpose ?? ''} onChange={e => set('purpose', e.target.value)} /></label>
    <label className="fld"><span>To Meet</span><select className="in" value={f.host_user_id} onChange={e => set('host_user_id', e.target.value)}><option value="">Someone else…</option>{(hosts ?? []).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
    {!f.host_user_id && <label className="fld"><span>Name or Department</span><input className="in" value={f.host_name ?? ''} onChange={e => set('host_name', e.target.value)} /></label>}
    {f.kind === 'visitor' && <label className="fld"><span>People</span><input className="in num" inputMode="numeric" value={f.people} onChange={e => set('people', e.target.value)} /></label>}
    <label className="fld"><span>ID Shown</span><select className="in" value={f.id_type ?? ''} onChange={e => set('id_type', e.target.value)}><option value="">None</option>{Object.entries(IDT).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
    {f.id_type && <label className="fld"><span>ID Number (only the last 4 are kept)</span><input className="in" value={f.id_no} onChange={e => set('id_no', e.target.value)} /></label>}
    <label className="fld"><span>Vehicle No</span><input className="in" value={f.vehicle_no ?? ''} onChange={e => set('vehicle_no', e.target.value)} /></label>
    <label className="fld"><span>Carrying</span><input className="in" value={f.carrying ?? ''} onChange={e => set('carrying', e.target.value)} /></label>
    {f.kind.startsWith('material') && <label className="fld"><span>Bill / Challan No</span><input className="in" value={f.doc_ref ?? ''} onChange={e => set('doc_ref', e.target.value)} /></label>}
    {t === 'VR01' && <label className="fld"><span>Expected On (for a later visit)</span><DateInput className="in" value={f.expected_on} onChange={e => set('expected_on', e.target.value)} /></label>}
  </div>{msg && <ul className="errs"><li>{msg}</li></ul>}
    <div className="foot"><span className="r"></span>{t === 'VR01' && <button className="btn" onClick={() => setForm(false)}>Back</button>}
      {t === 'VR01' && <button className="btn" onClick={() => save(true)} disabled={!f.expected_on}>Note as Expected</button>}<button className="btn p" onClick={() => save(false)}>Check In and Print Pass</button></div></div>;

  // PRN-09: the pass prints alone, with our name, the purpose and signature lines.
  const passCard = pass && <div className="cd gk-pass">{company?.name && <div className="gk-co">{company.name}</div>}<div className="gk-kind">{pass.kind === 'visitor' ? 'Visitor Pass' : 'Gate Pass'}</div><div className="gk-no">{pass.pass_no}</div><dl className="kv"><dt>{KIND[pass.kind]}</dt><dd><b>{pass.name}</b>{pass.people > 1 ? ` + ${pass.people - 1}` : ''}</dd>
    {pass.from_company && <><dt>From</dt><dd>{pass.from_company}</dd></>}{pass.host && <><dt>To meet</dt><dd>{pass.host}</dd></>}{pass.vehicle_no && <><dt>Vehicle</dt><dd>{pass.vehicle_no}</dd></>}
    {pass.purpose && <><dt>Purpose</dt><dd>{pass.purpose}</dd></>}{pass.carrying && <><dt>Carrying</dt><dd>{pass.carrying}</dd></>}{pass.id_type && pass.id_last4 && <><dt>ID</dt><dd>{pass.id_type.toUpperCase()} ending {pass.id_last4}</dd></>}
    <dt>In</dt><dd>{ddmmyyyy(pass.in_at.slice(0, 10))} {tm(pass.in_at)}</dd><dt>Out</dt><dd></dd></dl><p className="note">Return this pass at the gate when leaving.</p>
    <div className="gk-sign"><div>Visitor</div><div>Person met</div><div>Security</div></div>
    <div className="foot no-print"><span className="r"></span><button className="btn" onClick={() => setPass(null)}>Close</button><button className="btn p" onClick={() => window.print()}>Print Pass</button></div></div>;

  return <div>
    <div className="path no-print">Inventory › Gate › <b>{TABS[t]}</b></div>
    <div className="ph no-print"><div><h1>{TABS[t]}</h1><p>{t === 'VR01' ? 'Everyone and everything through the gate on a day: visitors, vehicles, goods in and out, with pass numbers and times. Note visitors you expect so the gate only has to check them in. Only the last 4 characters of an ID are kept.'
      : 'For the gate desk or a tablet at reception: type the mobile number and a repeat visitor\'s details fill in; check in prints a pass. Type the pass number to check out.'}</p></div>
      <div className="tools rp-bar">{t === 'VR01' && <><DateInput className="in" value={date} onChange={e => setDate(e.target.value)} />
        <select className="in" value={st} onChange={e => setSt(e.target.value)}><option value="">All</option>{Object.entries(ST).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select>
        <button className="btn" onClick={exp} disabled={!r}>Export</button><button className="btn p" onClick={() => { setMsg(''); setForm(true); }}>New Entry</button></>}</div></div>
    <div className="cd no-print"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {err && <div className="cd empty">{err}</div>}
    {passCard}

    {t === 'VR01' && r && !pass && <>
      <div className="rp-cards"><div className="cd"><span>People inside now</span><b>{r.inside.people}</b></div><div className="cd"><span>Vehicles inside</span><b>{r.inside.vehicles}</b></div>
        <div className="cd"><span>Entries on {ddmmyyyy(r.date)}</span><b>{r.today}</b></div><div className="cd"><span>Expected</span><b>{r.expected}</b></div></div>
      <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Pass</th><th>Who</th><th>To Meet / Purpose</th><th>Vehicle</th><th>In</th><th>Out</th><th>Status</th><th></th></tr></thead>
        <tbody>{r.rows.length ? r.rows.map((x: any) => <tr key={x.id}><td>{x.pass_no}<small>{KIND[x.kind]}</small></td><td><b>{x.name}</b>{x.people > 1 ? ` + ${x.people - 1}` : ''}<small>{[x.from_company, x.phone].filter(Boolean).join(' · ')}</small></td>
          <td>{x.host ?? ''}<small>{x.purpose ?? x.carrying ?? ''}</small></td><td>{x.vehicle_no ?? ''}</td><td>{tm(x.in_at)}</td><td>{tm(x.out_at)}</td>
          <td><span className={'pill ' + (x.overstay ? 'bad' : ST[x.status][1])}>{x.overstay ? `Inside ${x.hours} h` : ST[x.status][0]}</span></td>
          <td className="row-act">{x.status === 'in' && <button className="btn t" onClick={() => out(x.pass_no)}>Check Out</button>}{x.status === 'expected' && <button className="btn t" onClick={() => arrive(x.id)}>Arrived</button>}</td></tr>)
          : <tr><td colSpan={8} className="empty">No gate entries on this day.</td></tr>}</tbody></table></div></div></div>
        {form && <div className="col view">{entry}</div>}</div></>}

    {t === 'GK01' && !pass && <div className="ent"><div className="col view">{entry}</div>
      <div className="col view"><div className="cd"><h2 data-sn="2">Check Out</h2><div className="fg one gk"><label className="fld"><span>Pass Number</span><input className="in" value={outNo} onChange={e => setOutNo(e.target.value.toUpperCase())} onKeyDown={e => e.key === 'Enter' && outNo && out(outNo)} /></label></div>
        <div className="foot"><span className="r"></span><button className="btn p" onClick={() => out(outNo)} disabled={!outNo}>Check Out</button></div></div></div></div>}
  </div>;
}
