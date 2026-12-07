// CD01 Collections: what customers owe, what is overdue, days sales outstanding, money in, promises to pay and who to follow up today.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { inr } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const STATE: Record<string, string> = { kept: 'ok', 'part kept': 'warn', broken: 'bad', open: 'info', 'part paid': 'info' };

export function Collections({ toast, go }: Ctx) {
  const [to, setTo] = useState(today());
  const { data: d, reload } = useLoad<any>(`/api/collections?to=${to}`);
  const { data: ps, reload: rePs } = useLoad<any[]>(`/api/collections/promises?to=${to}`);
  const [pr, setPr] = useState<any>(null); const [f, setF] = useState({ pay_by: '', amount: '', note: '' }); const [err, setErr] = useState('');
  const save = async () => { try { await send('POST', '/api/collections/promises', { ledger_id: pr.id, promised_on: to, pay_by: f.pay_by, amount: Number(f.amount), note: f.note });
    toast(`Promise from ${pr.name} noted`); setPr(null); setF({ pay_by: '', amount: '', note: '' }); setErr(''); reload(); rePs(); } catch (e: any) { setErr(e.message); } };
  const max = Math.max(1, ...(d?.buckets || []).map((b: any) => b.amount));
  const trend = d && d.collected.prev30 > 0 ? Math.round((d.collected.last30 / d.collected.prev30 - 1) * 100) : null;
  return <div>
    <div className="path">Reports › Outstanding › <b>Collections</b></div>
    <div className="ph"><div><h1>Collections</h1><p>{d ? <>Money owed by customers on {ddmmyyyy(d.to)}, who to follow up and what they promised. {d.actionsToday ? <span className="pill warn">{d.actionsToday} to follow up</span> : <span className="pill ok">Nothing to follow up today</span>}</> : 'Loading…'}</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>As on</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label>
        <button className="btn" onClick={() => go('RM01')}>Payment Reminders</button></div></div>
    {d && <div className="rp-cards">
      <div className="cd"><span>Receivable</span><b>₹{inr(d.receivable)}</b></div>
      <div className="cd"><span>Overdue</span><b>₹{inr(d.overdue)}</b><span>{d.overduePct}% of receivable</span></div>
      <div className="cd"><span>Days sales outstanding</span><b>{d.dso ?? '—'}{d.dso != null && ' days'}</b><span>on sales of the last 90 days</span></div>
      <div className="cd"><span>Collected this month</span><b>₹{inr(d.collected.month)}</b><span>Last 30 days ₹{inr(d.collected.last30)}{trend != null && ` (${trend >= 0 ? '+' : ''}${trend}%)`}</span></div>
      <div className="cd"><span>Promised this week</span><b>₹{inr(d.promises.dueThisWeek)}</b><span>{d.promises.open} open{d.promises.broken ? ` · ${d.promises.broken} broken in 30 days` : ''}{d.promises.keptPct != null ? ` · ${d.promises.keptPct}% kept` : ''}</span></div>
    </div>}
    <div className="cd-stack">
        {pr && <div className="cd"><h2 data-sn="1">Promise from {pr.name}</h2><div className="fg">
          <label className="fld"><span>Pay By <i>*</i></span><DateInput className="in" value={f.pay_by} onChange={e => setF({ ...f, pay_by: e.target.value })} /></label>
          <label className="fld"><span>Amount ₹ <i>*</i></span><input className="in num" inputMode="decimal" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></label>
          <label className="fld"><span>Note</span><input className="in" maxLength={300} placeholder="Who promised, how" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label></div>
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setPr(null)}>Close</button><button className="btn p" disabled={!f.pay_by || !(Number(f.amount) > 0)} onClick={save}>Save Promise</button></div></div>}
        <div className="cd"><h2 data-sn="2">Customers</h2><div className="tw"><table className="rp"><thead><tr><th>Customer</th><th className="num">Balance ₹</th><th className="num">Overdue ₹</th><th className="num">Oldest</th><th>Last Follow-up</th><th>Promise</th><th>To Do</th><th></th></tr></thead>
          <tbody>{d?.parties.map((p: any) => <tr key={p.id} className={pr?.id === p.id ? 'on' : ''}><td>{p.name}{p.phone && <small>{p.phone}</small>}</td><td className="num">{inr(p.balance)}</td><td className={'num' + (p.overdue > 0 ? ' neg' : '')}>{p.overdue ? inr(p.overdue) : ''}</td>
            <td className="num">{p.oldest ? p.oldest + ' d' : ''}</td><td>{p.last ? <>{ddmmyyyy(p.last.on)}<small>{p.last.channel}{p.next_on ? ' · next ' + ddmmyyyy(p.next_on) : ''}</small></> : '—'}</td>
            <td>{p.promise ? <>₹{inr(p.promise.amount)}<small>by {ddmmyyyy(p.promise.pay_by)}</small></> : ''}</td>
            <td>{p.action && <span className={'pill ' + (p.action === 'Promise due' ? 'info' : 'warn')}>{p.action}</span>}</td>
            <td><button className="btn t" onClick={() => { setPr(p); setF({ pay_by: '', amount: String(p.overdue || p.balance), note: '' }); }}>Promise</button></td></tr>)}
            {d && !d.parties.length && <tr><td colSpan={8} className="empty">No customer owes anything on this date.</td></tr>}</tbody></table></div></div>
      <div className="g2">
        {d && <div className="cd"><h2 data-sn="3">Ageing</h2><div className="tw"><table className="rp"><tbody>{d.buckets.map((b: any) => <tr key={b.key}><td>{b.label}</td>
          <td style={{ width: '45%' }}><div className="meter"><span style={{ width: `${b.amount / max * 100}%` }} /></div></td><td className="num">{inr(b.amount)}</td></tr>)}</tbody></table></div></div>}
        <div className="cd"><h2 data-sn="4">Promises</h2><ul className="ls">{ps?.length ? ps.slice(0, 12).map(p => <li key={p.id}><span>{p.party}<small>By {ddmmyyyy(p.pay_by)} · ₹{inr(p.amount)} · received ₹{inr(p.received)}{p.note ? ' · ' + p.note : ''}</small></span><span className={'pill ' + STATE[p.state]}>{p.state}</span></li>) : <li className="note">No promises noted yet.</li>}</ul></div>
      </div>
    </div>
  </div>;
}
