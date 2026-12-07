// CPX-01 Capex Projects (CPX1): budget by head against spend booked to each project's capital work-in-progress ledger,
// tagging spend to heads, capitalisation to fixed assets, and closing.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, amt, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const STATE: Record<string, [string, string]> = { open: ['Open', 'warn'], capitalised: ['Capitalised', 'ok'], closed: ['Closed', 'mute'], cancelled: ['Cancelled', 'mute'] };
const today = () => new Date().toLocaleDateString('en-CA');
const Err = ({ msg }: { msg: string }) => msg ? <ul className="errs"><li>{msg}</li></ul> : null;
const Pill = ({ s }: { s: string }) => { const [n, k] = STATE[s] ?? [s, 'mute']; return <span className={'pill ' + k}>{n}</span>; };

export function CapexScreens({ toast }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/capex/projects'); const { data: s, reload: reloadS } = useLoad<any>('/api/capex/summary'); const { data: classes } = useLoad<any[]>('/api/assets/classes');
  const [selId, setSelId] = useState<string | null>(null); const { data: sel, reload: reloadSel } = useLoad<any>(selId ? '/api/capex/projects/' + selId : null);
  const [f, setF] = useState<any>(null); const [mode, setMode] = useState(''); const [x, setX] = useState<any>({}); const [msg, setMsg] = useState('');
  const run = async (fn: () => Promise<any>, m: (r: any) => string, close = false) => { setMsg(''); try { const r = await fn(); toast(m(r)); setMode(''); if (close) setF(null); reload(); reloadS(); reloadSel(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => list && csv('Capex Projects', [['Project', 'Name', 'Start', 'Target', 'Budget', 'Spent', 'Used %', 'Capitalised', 'In CWIP', 'Status'], ...list.map(p => [p.number, p.name, p.start_on, p.target_on, p.budget, p.spent, p.used_pct, p.capitalised, p.cwip, STATE[p.status]?.[0]])]);
  const H = (i: number, k: string, v: string) => setF({ ...f, heads: f.heads.map((h: any, j: number) => j === i ? { ...h, [k]: v } : h) });
  return <div>
    <div className="path">Finance › Capex › <b>Capex Projects</b></div>
    <div className="ph"><div><h1>Capex Projects</h1><p>Each project gets its own capital work-in-progress ledger: book contractor bills, machine purchases and payments to it as usual and they show here as spend against the budget. When the work is ready for use, capitalise it into fixed assets so depreciation starts.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={exp} disabled={!list}>Export</button>
        <button className="btn p" onClick={() => { setMsg(''); setSelId(null); setF({ name: '', purpose: '', budget: '', start_on: today(), target_on: '', approval_ref: '', heads: [{ head: 'Civil', budget: '' }, { head: 'Plant and machinery', budget: '' }] }); }}>New Project</button></div></div>
    {s && <section className="kp">{[['Open Projects', s.open], ['Budget', '₹' + (amt(s.budget) || '0')], ['Spent', '₹' + (amt(s.spent) || '0')], ['In Capital WIP', '₹' + (amt(s.cwip) || '0')]].map(([l, v]) => <div key={l as string}><small>{l}</small><b>{v}</b></div>)}</section>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Project</th><th>Period</th><th className="num">Budget</th><th className="num">Spent</th><th>Used</th><th className="num">In CWIP</th><th>Status</th></tr></thead>
      <tbody>{list?.length ? list.map(p => <tr key={p.id} className="click" onClick={() => { setMsg(''); setF(null); setMode(''); setSelId(p.id); }}><td><span className="mono">{p.number}</span> {p.name}{p.approval_ref ? <small>{p.approval_ref}</small> : null}</td>
        <td>{ddmmyyyy(p.start_on)}{p.target_on ? ` to ${ddmmyyyy(p.target_on)}` : ''}{p.late ? <small className="neg-t">past target date</small> : null}</td><td className="num">{amt(p.budget)}</td><td className="num">{amt(p.spent)}</td>
        <td><div className={'meter' + (p.over ? '' : ' ok')}><span style={{ width: `${Math.min(100, p.used_pct)}%` }} /></div><small className={p.over ? 'neg-t' : ''}>{p.used_pct}%{p.over ? ' over budget' : ''}</small></td><td className="num">{amt(p.cwip)}</td><td><Pill s={p.status} /></td></tr>)
        : <tr><td colSpan={7} className="empty">{list ? 'No capex projects yet. Start one with New Project.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>
      {sel && <div className="col view"><div className="cd"><h2 data-sn="1">{sel.number} · {sel.name}</h2>
        <p className="note">Ledger <b>{sel.ledger}</b>: book spend for this project to it. Budget ₹{amt(sel.budget)}, spent ₹{amt(sel.spent)}, capitalised ₹{amt(sel.capitalised)}, in capital work-in-progress ₹{amt(sel.cwip)}.{sel.purpose ? ` ${sel.purpose}` : ''}{sel.close_note ? ` Closed: ${sel.close_note}.` : ''}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Head</th><th className="num">Budget</th><th className="num">Spent</th><th className="num">Left</th></tr></thead><tbody>{sel.by_head.map((h: any) => <tr key={h.head}><td>{h.head}</td><td className="num">{amt(h.budget)}</td><td className="num">{amt(h.spent)}</td><td className={'num' + (h.left < 0 ? ' neg-t' : '')}>{amt(h.left)}</td></tr>)}</tbody></table></div>
        <h2 data-sn="2">Spend</h2><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Entry</th><th>Party / Narration</th><th className="num">Amount</th><th>Head</th></tr></thead><tbody>{sel.lines.length ? sel.lines.map((l: any) => <tr key={l.id}><td>{ddmmyyyy(l.date)}</td><td className="mono">{l.number}</td><td className="wr">{l.party}{l.narration ? <small>{l.narration}</small> : null}</td><td className="num">{amt(l.amount)}</td>
          <td>{sel.heads.length && sel.status === 'open' ? <select className="in" aria-label={'head ' + l.number} value={sel.tags[l.id] ?? ''} onChange={e => run(() => send('PUT', `/api/capex/projects/${sel.id}/tag`, { line_id: l.id, head: e.target.value }), () => 'Tagged')}><option value="">Not tagged</option>{sel.heads.map((h: any) => <option key={h.head} value={h.head}>{h.head}</option>)}</select> : sel.tags[l.id] ?? ''}</td></tr>)
          : <tr><td colSpan={5} className="empty">Nothing booked to {sel.ledger} yet.</td></tr>}</tbody></table></div>
        {sel.capitalisations.length ? <><h2 data-sn="3">Capitalised</h2><div className="tw"><table className="rp"><tbody>{sel.capitalisations.map((k: any) => <tr key={k.id}><td>{ddmmyyyy(k.date)}</td><td className="mono">{k.voucher}</td><td className="wr">{k.assets.map((a: any) => `${a.code} ${a.name}`).join(', ')}</td><td className="num">{amt(k.amount)}</td><td>{['open', 'capitalised'].includes(sel.status) && <button className="btn" onClick={() => { const why = window.prompt(`Undo capitalisation ${k.voucher}? The assets come off the register and the journal is cancelled. Reason:`); if (why) run(() => send('POST', `/api/capex/projects/${sel.id}/capitalisations/${k.id}/undo`, { reason: why }), () => `${k.voucher} undone`); }}>Undo</button>}</td></tr>)}</tbody></table></div></> : null}
        {mode === 'cap' && <><h2 data-sn="4">Capitalise</h2><div className="fg"><label className="fld"><span>Date</span><DateInput className="in" value={x.date} onChange={e => setX({ ...x, date: e.target.value })} /></label></div>
          <div className="tw"><table className="rp grid"><thead><tr><th>Asset</th><th>Class</th><th className="num">Cost</th><th>Put to Use</th><th>Location</th></tr></thead><tbody>{x.assets.map((a: any, i: number) => { const A = (k: string, v: string) => setX({ ...x, assets: x.assets.map((y: any, j: number) => j === i ? { ...y, [k]: v } : y) }); return <tr key={i}>
            <td><input className="in" aria-label={'asset ' + (i + 1)} value={a.name} onChange={e => A('name', e.target.value)} /></td>
            <td><select className="in" aria-label={'class ' + (i + 1)} value={a.class_id} onChange={e => A('class_id', e.target.value)}><option value="">Choose…</option>{(classes ?? []).map(k => <option key={k.id} value={k.id}>{k.name}</option>)}</select></td>
            <td><input className="in num" aria-label={'cost ' + (i + 1)} value={a.cost} onChange={e => A('cost', e.target.value)} /></td>
            <td><DateInput className="in" aria-label={'put to use ' + (i + 1)} value={a.put_to_use} onChange={e => A('put_to_use', e.target.value)} /></td>
            <td><input className="in" aria-label={'location ' + (i + 1)} value={a.location} onChange={e => A('location', e.target.value)} /></td></tr>; })}</tbody></table></div>
          <p className="note">Total ₹{amt(x.assets.reduce((t: number, a: any) => t + (Number(a.cost) || 0), 0))} of ₹{amt(sel.cwip)} in capital work-in-progress.</p></>}
        {mode === 'close' && <div className="fg"><label className="fld wide"><span>Closing Note</span><input className="in" autoFocus value={x.note} onChange={e => setX({ ...x, note: e.target.value })} /></label></div>}
        <Err msg={msg} />
        <div className="foot">{sel.status === 'open' && <button className="btn" onClick={() => { setSelId(null); setF({ ...sel, target_on: sel.target_on ?? '', approval_ref: sel.approval_ref ?? '', purpose: sel.purpose ?? '' }); }}>Edit</button>}
          {mode === 'cap' && <button className="btn" onClick={() => setX({ ...x, assets: [...x.assets, { name: '', class_id: '', cost: '', put_to_use: x.date, location: '' }] })}>Add Asset</button>}
          {!mode && ['open', 'capitalised'].includes(sel.status) && <button className="btn" onClick={() => { setMsg(''); setMode('close'); setX({ note: '' }); }}>Close Project</button>}
          <span className="r"></span><button className="btn" onClick={() => { if (mode) setMode(''); else setSelId(null); }}>Close</button>
          {!mode && sel.cwip > 0 && <button className="btn p" onClick={() => { setMsg(''); setMode('cap'); setX({ date: today(), assets: [{ name: sel.name, class_id: '', cost: String(sel.cwip), put_to_use: today(), location: '' }] }); }}>Capitalise</button>}
          {mode === 'cap' && <button className="btn p" onClick={() => run(() => send('POST', `/api/capex/projects/${sel.id}/capitalise`, x), r => `${r.voucher}: ${r.assets.map((a: any) => a.code).join(', ')} added to fixed assets`)}>Capitalise</button>}
          {mode === 'close' && <button className="btn p" onClick={() => run(() => send('POST', `/api/capex/projects/${sel.id}/close`, x), r => `Project ${r.status}`)}>Close Project</button>}</div></div></div>}
      {f && <div className="col view"><div className="cd"><h2 data-sn="5">{f.id ? `Edit ${f.number}` : 'New Project'}</h2><div className="fg">
        <label className="fld wide"><span>Project Name</span><input className="in" autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label className="fld"><span>Approved Budget ₹</span><input className="in" value={f.budget} onChange={e => setF({ ...f, budget: e.target.value })} /></label>
        <label className="fld"><span>Start</span><DateInput className="in" value={f.start_on} onChange={e => setF({ ...f, start_on: e.target.value })} /></label>
        <label className="fld"><span>Target Completion</span><DateInput className="in" value={f.target_on} onChange={e => setF({ ...f, target_on: e.target.value })} /></label>
        <label className="fld"><span>Approval (Board Resolution)</span><input className="in" value={f.approval_ref} onChange={e => setF({ ...f, approval_ref: e.target.value })} /></label>
        <label className="fld wide"><span>Purpose</span><input className="in" value={f.purpose} onChange={e => setF({ ...f, purpose: e.target.value })} /></label></div>
        <h2 data-sn="6">Budget by Head</h2><p className="note">Optional. When given, the heads must add up to the budget.</p>
        <div className="tw"><table className="rp grid"><thead><tr><th>Head</th><th className="num">Budget</th></tr></thead><tbody>{f.heads.map((h: any, i: number) => <tr key={i}><td><input className="in" aria-label={'head ' + (i + 1)} value={h.head} onChange={e => H(i, 'head', e.target.value)} /></td>
          <td><input className="in num" aria-label={'head budget ' + (i + 1)} value={h.budget} onChange={e => H(i, 'budget', e.target.value)} /></td></tr>)}</tbody></table></div>
        <Err msg={msg} />
        <div className="foot"><button className="btn" onClick={() => setF({ ...f, heads: [...f.heads, { head: '', budget: '' }] })}>Add Head</button><span className="r"></span><button className="btn" onClick={() => setF(null)}>Close</button>
          <button className="btn p" onClick={() => { const body = { ...f, heads: f.heads.filter((h: any) => h.head && h.budget !== '') }; run(() => f.id ? send('PUT', `/api/capex/projects/${f.id}`, body) : send('POST', '/api/capex/projects', body), r => f.id ? `${f.number} saved` : `${r.number} started; book spend to ${r.ledger}`, true); }}>Save Project</button></div></div></div>}
    </div></div>;
}
