// CAL1 Compliance Calendar: GST returns, TDS and TCS deposits and statements, income tax and GST notices, by due date.
// Filings are marked done with the date and acknowledgement; TDS deposits and notices follow the books.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const shift = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const ST: Record<string, [string, string]> = { overdue: ['Overdue', 'bad'], due_soon: ['Due within 7 days', 'warn'], upcoming: ['Upcoming', 'info'], done: ['Done', 'ok'], done_late: ['Done late', 'warn'] };
const month = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function Compliance({ toast, go }: Ctx) {
  const [from, setFrom] = useState(shift(today(), -31)); const [to, setTo] = useState(shift(today(), 92)); const [area, setArea] = useState(''); const [hideDone, setHideDone] = useState(false);
  const { data: r, err, reload } = useLoad<any>(`/api/compliance/calendar?from=${from}&to=${to}`);
  const [mark, setMark] = useState<any>(null);
  const save = async () => { try { await send('POST', '/api/compliance/done', mark); toast('Marked done'); setMark(null); reload(); } catch (e: any) { toast(e.message); } };
  const undo = async (x: any) => { try { await send('DELETE', `/api/compliance/done?key=${encodeURIComponent(x.key)}`); toast('Marked not done'); reload(); } catch (e: any) { toast(e.message); } };
  const rows = (r?.items || []).filter((x: any) => (!area || x.area === area) && (!hideDone || !x.status.startsWith('done')));
  const exp = () => r && csv(`Compliance ${from} to ${to}`, [['Due', 'Area', 'Filing', 'Details', 'Status', 'Done on', 'Reference'], ...r.items.map((x: any) => [x.date, x.area, x.title, x.detail, ST[x.status][0], x.done_on, x.ref])]);
  let last = '';
  return <div>
    <div className="path">GST › Compliance › <b>Compliance Calendar</b></div>
    <div className="ph"><div><h1>Compliance Calendar</h1><p>Every return and payment due for this company, worked out from its GST registrations (monthly, QRMP or composition), TDS and TCS, income tax and open GST notices. Mark a filing done with its date and acknowledgement number; TDS deposits and notices update from their own screens.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>From</span><input className="in" type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label className="rp-d"><span>To</span><input className="in" type="date" value={to} onChange={e => setTo(e.target.value)} /></label><button className="btn" onClick={exp} disabled={!r}>Excel (CSV)</button></div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Overdue</span><b className={r.counts.overdue ? 'neg-t' : ''}>{r.counts.overdue}</b></div><div className="cd"><span>Due within 7 days</span><b>{r.counts.due_soon}</b></div>
        <div className="cd"><span>Upcoming</span><b>{r.counts.upcoming}</b></div><div className="cd"><span>Done</span><b>{r.counts.done}</b></div></div>
      <div className="cd"><div className="tabs">{[['', 'All'], ['GST', 'GST'], ['TDS', 'TDS and TCS'], ['Income tax', 'Income Tax'], ['Notice', 'Notices']].map(([k, n]) => <button key={k} className={area === k ? 'on' : ''} onClick={() => setArea(k)}>{n}</button>)}</div>
        <div className="foot"><label className="chkl"><input type="checkbox" checked={hideDone} onChange={e => setHideDone(e.target.checked)} />Hide done</label></div>
        {rows.length ? <div className="tw"><table className="rp"><thead><tr><th>Due</th><th>Filing</th><th>Details</th><th>Status</th><th>Done</th><th></th></tr></thead>
          <tbody>{rows.map((x: any) => { const m = month(x.date); const head = m !== last; last = m; return [
            head && <tr key={'h' + m} className="grp"><td colSpan={6}><b>{m}</b></td></tr>,
            <tr key={x.key} className={mark?.key === x.key ? 'on' : ''}><td>{ddmmyyyy(x.date)}</td><td><b>{x.title}</b><small>{x.area}</small></td><td className="wr">{x.detail}</td>
              <td><span className={'pill ' + ST[x.status][1]}>{ST[x.status][0]}</span></td>
              <td>{x.done_on ? ddmmyyyy(x.done_on) : ''}{x.ref && <small className="code">{x.ref}</small>}</td>
              <td className="row-act">{x.go && <button className="btn t" onClick={() => go(x.go)}>Open</button>}
                {!x.auto && (x.status.startsWith('done') ? <button className="btn t" onClick={() => undo(x)}>Undo</button> : <button className="btn t" onClick={() => setMark({ key: x.key, done_on: today(), ref: '', title: x.title + ' · ' + x.detail })}>Mark Done</button>)}</td></tr>]; })}</tbody></table></div>
          : <p className="note cd-pad">Nothing in this range.</p>}
        {mark && <div className="fg"><label className="fld fl w"><span>Mark Done</span><input className="in" value={mark.title} readOnly /></label>
          <label className="fld"><span>Filed or Paid On <i>*</i></span><input className="in" type="date" value={mark.done_on} onChange={e => setMark({ ...mark, done_on: e.target.value })} /></label>
          <label className="fld"><span>ARN or Reference</span><input className="in code" maxLength={60} value={mark.ref} onChange={e => setMark({ ...mark, ref: e.target.value })} /></label></div>}
        {mark && <div className="foot"><span className="r"></span><button className="btn" onClick={() => setMark(null)}>Cancel</button><button className="btn p" onClick={save}>Save</button></div>}
      </div></div>}
  </div>;
}
