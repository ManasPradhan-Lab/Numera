// CAR1 CA Review Checklist: a simple to-do list for CAs. Each check says what to do, which screen, and the expected result.
// The CA marks it Done or Needs Change with a comment; the team marks it Fixed so the CA can recheck. Every mark is kept.
import { useState } from 'react';
import { useLoad, send } from '../lib/ui';
import { csv } from '../lib/report';
import { CODES } from '../lib/menu';
import type { Ctx } from '../shell/Shell';

const ST: Record<string, [string, string]> = { open: ['To Check', 'mute'], done: ['Done', 'ok'], change: ['Needs Change', 'bad'], fixed: ['Fixed, Recheck', 'warn'] };
const AREAS = ['Accounting', 'GST', 'TDS', 'Inventory', 'Payroll', 'Reports', 'Other'];
const when = (s?: string) => s ? s.slice(0, 10).split('-').reverse().join('-') + s.slice(10) : '';

export function CaReview({ toast, go }: Ctx) {
  const { data: r, err, reload } = useLoad<any>('/api/ca-review');
  const [area, setArea] = useState(''); const [st, setSt] = useState(''); const [q, setQ] = useState('');
  const [open, setOpen] = useState<any>(null); const [note, setNote] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const [add, setAdd] = useState<any>(null);
  const rows: any[] = (r?.rows ?? []).filter((x: any) => (!area || x.area === area) && (!st || x.status === st)
    && (!q || `${x.title} ${x.steps} ${x.screen ?? ''} ${x.comment ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const areas = Array.from(new Set<string>((r?.rows ?? []).map((x: any) => x.area)));
  const t = r?.totals; const pct = t?.all ? Math.round(t.done * 100 / t.all) : 0;

  const show = (x: any) => { setAdd(null); setMsg(''); setNote(''); setOpen(x); };
  const mark = async (status: string) => { setMsg(''); setBusy(true);
    try { const x = await send('POST', `/api/ca-review/${open.id}/mark`, { status, comment: note });
      toast(`${x.title}: ${ST[status][0]}`); setNote(''); reload();
      // Move to the next check still to do, so a CA can go down the list.
      const i = rows.findIndex(y => y.id === open.id); const next = rows.slice(i + 1).find(y => y.status === 'open' || y.status === 'fixed');
      setOpen(status === 'fixed' || !next ? x : next); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const save = async () => { setMsg(''); setBusy(true);
    try { await send('POST', '/api/ca-review', add); toast('Check added'); setAdd(null); reload(); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); } };
  const remove = async () => { if (!window.confirm('Remove this check?')) return;
    try { await send('DELETE', `/api/ca-review/${open.id}`); setOpen(null); reload(); } catch (e: any) { setMsg(e.message); } };
  const exp = () => r && csv('CA review checklist', [['No', 'Area', 'Screen', 'Check', 'What to Check', 'Expected Result', 'Status', 'Comment', 'Reviewer', 'Reviewed On'],
    ...r.rows.map((x: any, i: number) => [i + 1, x.area, x.screen, x.title, x.steps, x.expected, ST[x.status][0], x.comment, x.reviewer, when(x.reviewed_at)])]);

  return <div>
    <div className="path">Reports › Review › <b>CA Review Checklist</b></div>
    <div className="ph"><div><h1>CA Review Checklist</h1><p>Go down the list: open the screen, do what the check says, compare with the expected result, then mark it Done or Needs Change with a comment. The team fixes what needs change and marks it Fixed for you to recheck.</p></div>
      <div className="tools rp-bar">
        <select className="in" aria-label="Area" value={area} onChange={e => setArea(e.target.value)}><option value="">All Areas</option>{areas.map(a => <option key={a}>{a}</option>)}</select>
        <select className="in" aria-label="Status" value={st} onChange={e => setSt(e.target.value)}><option value="">All</option>{Object.entries(ST).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select>
        <input className="in" aria-label="Find" placeholder="Find…" value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn" onClick={exp} disabled={!r}>Export</button>
        {r?.can.add && <button className="btn" onClick={() => { setOpen(null); setMsg(''); setAdd({ area: area || 'Accounting', screen: '', title: '', steps: '', expected: '' }); }}>Add Check</button>}</div></div>
    {err && <div className="cd empty">{err}</div>}
    {t && <div className="rp-cards"><div className="cd"><span>Checks</span><b>{t.all}</b></div><div className="cd"><span>Done</span><b>{t.done} ({pct}%)</b></div>
      <div className="cd"><span>To Check</span><b>{t.open}</b></div><div className="cd"><span>Needs Change</span><b>{t.change}</b></div><div className="cd"><span>Fixed, Recheck</span><b>{t.fixed}</b></div></div>}
    <div className="ent"><div className="col view"><div className="cd"><div className="tw"><table className="rp"><thead><tr><th>No</th><th>Area</th><th>Check</th><th>Screen</th><th>Status</th><th>Comment</th></tr></thead>
      <tbody>{rows.length ? rows.map(x => <tr key={x.id} className={'click' + (open?.id === x.id ? ' sel' : '')} onClick={() => show(x)}>
        <td>{r.rows.indexOf(x) + 1}</td><td>{x.area}</td><td className="wr"><b>{x.title}</b><small>{x.steps}</small></td><td>{x.screen ?? ''}</td>
        <td><span className={'pill ' + ST[x.status][1]}>{ST[x.status][0]}</span>{x.reviewer && <small>{x.reviewer}, {when(x.reviewed_at).slice(0, 10)}</small>}</td>
        <td className="wr">{x.comment ?? ''}</td></tr>)
        : <tr><td colSpan={6} className="empty">{r ? 'No checks here.' : 'Loading…'}</td></tr>}</tbody></table></div></div></div>

      {open && <div className="col view"><div className="cd"><h2 data-sn="1">{open.title}</h2>
        <dl className="kv"><dt>Area</dt><dd>{open.area}</dd><dt>Status</dt><dd><span className={'pill ' + ST[open.status][1]}>{ST[open.status][0]}</span></dd>
          {open.reviewer && <><dt>Reviewed By</dt><dd>{open.reviewer}, {when(open.reviewed_at)}</dd></>}</dl>
        <div className="cd-pad"><h3>What to Check</h3><p>{open.steps}</p><h3>Expected Result</h3><p>{open.expected}</p>
          {open.screen && CODES[open.screen] && <p><button className="btn t" onClick={() => go(open.screen)}>Open {open.screen} {CODES[open.screen].title}</button></p>}
          {open.comment && <><h3>Latest Comment</h3><p>{open.comment}</p></>}</div>
        {(r.can.review || r.can.fix) && <label className="fld cd-pad"><span>Comment{open.status === 'open' ? ' (needed for Needs Change)' : ''}</span>
          <textarea className="in" rows={3} value={note} placeholder="What you found, what should change…" onChange={e => setNote(e.target.value)} /></label>}
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot">{r.can.add && !open.built_in && <button className="btn t" onClick={remove}>Remove</button>}<span className="r"></span>
          <button className="btn" onClick={() => setOpen(null)}>Close</button>
          {r.can.fix && open.status === 'change' && <button className="btn" disabled={busy} onClick={() => mark('fixed')}>Mark Fixed</button>}
          {r.can.review && open.status !== 'open' && <button className="btn" disabled={busy} onClick={() => mark('open')}>Reopen</button>}
          {r.can.review && <><button className="btn" disabled={busy} onClick={() => mark('change')}>Needs Change</button><button className="btn p" disabled={busy} onClick={() => mark('done')}>Mark Done</button></>}</div>
        {open.history?.length > 0 && <><h3 className="cd-pad">History</h3><div className="tw"><table className="rp"><thead><tr><th>When</th><th>By</th><th>Mark</th><th>Comment</th></tr></thead>
          <tbody>{[...open.history].reverse().map((e: any, i: number) => <tr key={i}><td>{new Date(e.at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}</td><td>{e.by}</td>
            <td><span className={'pill ' + ST[e.status][1]}>{ST[e.status][0]}</span></td><td className="wr">{e.comment ?? ''}</td></tr>)}</tbody></table></div></>}
      </div></div>}

      {add && <div className="col view"><div className="cd"><h2 data-sn="2">Add Check</h2><div className="fg">
        <label className="fld"><span>Area</span><select className="in" value={add.area} onChange={e => setAdd({ ...add, area: e.target.value })}>{AREAS.map(a => <option key={a}>{a}</option>)}</select></label>
        <label className="fld"><span>Screen Code</span><input className="in" placeholder="TB01" value={add.screen} onChange={e => setAdd({ ...add, screen: e.target.value.toUpperCase() })} /></label>
        <label className="fld"><span>Check</span><input className="in" value={add.title} onChange={e => setAdd({ ...add, title: e.target.value })} /></label></div>
        <label className="fld cd-pad"><span>What to Check</span><textarea className="in" rows={3} value={add.steps} onChange={e => setAdd({ ...add, steps: e.target.value })} /></label>
        <label className="fld cd-pad"><span>Expected Result</span><textarea className="in" rows={2} value={add.expected} onChange={e => setAdd({ ...add, expected: e.target.value })} /></label>
        {msg && <ul className="errs"><li>{msg}</li></ul>}
        <div className="foot"><span className="r"></span><button className="btn" onClick={() => setAdd(null)}>Close</button><button className="btn p" disabled={busy} onClick={save}>Save Check</button></div></div></div>}
    </div>
  </div>;
}
