// PC02 Lock Period and Closing Stock; PC01 Year-End Close.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { inr } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const ACTION: Record<string, string> = { lock: 'Lock date', closing_stock: 'Closing stock', year_close: 'Year closed' };
function History({ rows }: { rows: any[] }) {
  return <div className="cd"><h2 data-sn="1">Changes</h2><div className="tw"><table className="rp"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Before</th><th>After</th></tr></thead><tbody>
    {rows.map((h, i) => <tr key={i}><td>{new Date(h.at).toLocaleString('en-IN')}</td><td>{h.by_name}</td><td>{ACTION[h.action] || h.action}</td>
      <td className="note">{h.before ? Object.values(h.before).filter(v => v != null).join(' · ') || '—' : '—'}</td><td>{h.after ? Object.values(h.after).filter(v => v != null).join(' · ') || '—' : '—'}</td></tr>)}
    {!rows.length && <tr><td colSpan={5} className="empty">No changes yet.</td></tr>}</tbody></table></div></div>;
}

export function LockPeriod({ toast }: Ctx) {
  const { data, reload } = useLoad<any>('/api/period'); const [lock, setLock] = useState<string | null>(null);
  const [cs, setCs] = useState({ date: '', value: '' }); const [err, setErr] = useState('');
  const run = async (f: () => Promise<any>, ok: string) => { try { setErr(''); await f(); toast(ok); reload(); } catch (e: any) { setErr(e.message); } };
  const lockVal = lock ?? data?.lockDate ?? '';
  return <>
    <div className="path">Accounting › Period › <b>Lock Period</b></div>
    <div className="ph"><div><h1>Lock Period and Closing Stock</h1><p>Lock months whose returns are filed so nobody can change them. Closing stock values feed Profit and Loss and the Balance Sheet.</p></div></div>
    {err && <p className="msg bad" role="alert">{err}</p>}
    {data && <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="2">Lock Date{data.lockDate ? <span className="pill warn" style={{ marginInlineStart: 8 }}>Locked up to {ddmmyyyy(data.lockDate)}</span> : <span className="pill info" style={{ marginInlineStart: 8 }}>Not locked</span>}</h2>
          <div className="fg"><label className="fld"><span>Lock books up to and including</span><DateInput className="in" value={lockVal} onChange={e => setLock(e.target.value)} /></label></div>
          <div className="foot"><span className="note">Vouchers dated on or before this date cannot be added, changed, cancelled or deleted. Only the owner can move it back.</span><span className="r"></span>
            {data.lockDate && <button className="btn" onClick={() => run(() => send('PUT', '/api/period/lock', { lock_date: '' }), 'Lock removed')}>Remove Lock</button>}
            <button className="btn p" disabled={!lockVal || lockVal === data.lockDate} onClick={() => run(() => send('PUT', '/api/period/lock', { lock_date: lockVal }), `Locked up to ${ddmmyyyy(lockVal)}`)}>Lock</button></div></div>
        <div className="cd"><h2 data-sn="3">Closing Stock by Date</h2>
          <div className="tw"><table className="rp"><thead><tr><th>Valued on</th><th className="num">Closing stock ₹</th><th></th></tr></thead><tbody>
            {data.closingStock.map((s: any) => <tr key={s.date}><td>{ddmmyyyy(s.date)}</td><td className="num">{inr(s.value)}</td>
              <td className="num">{(!data.lockDate || s.date > data.lockDate) && <button className="btn t" onClick={() => run(() => send('PUT', '/api/period/closing-stock', { date: s.date, value: null }), 'Removed')}>Remove</button>}</td></tr>)}
            {!data.closingStock.length && <tr><td colSpan={3} className="empty">None entered. Reports use the stock ledgers' book value until you enter one.</td></tr>}</tbody></table></div>
          <div className="fg"><label className="fld"><span>Date</span><DateInput className="in" value={cs.date} onChange={e => setCs({ ...cs, date: e.target.value })} /></label>
            <label className="fld"><span>Value ₹</span><input className="in num" inputMode="decimal" value={cs.value} onChange={e => setCs({ ...cs, value: e.target.value })} /></label></div>
          <div className="foot"><span className="note">Use the value of stock counted at cost or market price, whichever is lower (AS 2).</span><span className="r"></span>
            <button className="btn p" disabled={!cs.date || cs.value === ''} onClick={() => run(async () => { await send('PUT', '/api/period/closing-stock', cs); setCs({ date: '', value: '' }); }, 'Closing stock saved')}>Save Value</button></div></div>
      </div>
      <div className="col view"><History rows={data.history} /></div>
    </div>}
  </>;
}

export function YearEnd({ toast, go }: Ctx) {
  const { data, reload } = useLoad<any>('/api/period'); const [pick, setPick] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const open = data?.years.filter((y: any) => y.status === 'open') || [];
  const fyId = pick || open[0]?.id || '';
  const { data: chk, reload: reChk } = useLoad<any>(fyId ? '/api/period/year-end/' + fyId : null);
  const ready = chk && chk.checks.every((c: any) => !c.block || c.ok);
  const close = async () => { setBusy(true); setErr('');
    try { const r = await send('POST', `/api/period/year-end/${fyId}/close`); toast(`${r.closed} closed; ${r.opened} open`); setPick(''); reload(); reChk(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return <>
    <div className="path">Accounting › Period › <b>Year-End Close</b></div>
    <div className="ph"><div><h1>Year-End Close</h1><p>Checks the year, carries closing stock into the new year, opens the next financial year and locks the closed one. Balances carry forward automatically.</p></div></div>
    {err && <p className="msg bad" role="alert">{err}</p>}
    {data && <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="2">Financial Years</h2><div className="tw"><table className="rp"><thead><tr><th>Year</th><th>From</th><th>To</th><th className="num">Vouchers</th><th>Status</th></tr></thead><tbody>
          {data.years.map((y: any) => <tr key={y.id} className={'click' + (y.id === fyId ? ' sel' : '')} onClick={() => y.status === 'open' && setPick(y.id)}><td><b>{y.label}</b></td><td>{ddmmyyyy(y.starts_on)}</td><td>{ddmmyyyy(y.ends_on)}</td><td className="num">{y.vouchers}</td>
            <td><span className={'pill ' + (y.status === 'open' ? 'ok' : 'info')}>{y.status === 'open' ? 'Open' : 'Closed'}</span></td></tr>)}</tbody></table></div></div>
        {chk && <div className="cd"><h2 data-sn="3">Before closing {chk.fy.label}</h2><div className="tw"><table className="rp"><tbody>
          {chk.checks.map((c: any) => <tr key={c.key}><td style={{ width: 28 }}>{c.ok ? <span className="pill ok">✓</span> : <span className={'pill ' + (c.block ? 'bad' : 'warn')}>{c.block ? '✕' : '!'}</span>}</td>
            <td><b>{c.label}</b><small>{c.detail}</small></td><td className="num">{c.key === 'stock' && !c.ok && <button className="btn t" onClick={() => go('PC02')}>Enter closing stock</button>}
              {c.key === 'drafts' && !c.ok && <button className="btn t" onClick={() => go('DB01')}>Open Day Book</button>}</td></tr>)}</tbody></table></div>
          <div className="foot"><span className="note">{ready ? 'Ready. Only the owner can close a year; it cannot be reopened from here.' : 'Fix the items marked ✕ first.'}</span><span className="r"></span>
            <button className="btn p" disabled={!ready || busy} onClick={close}>Close {chk.fy.label}</button></div></div>}
      </div>
      <div className="col view"><History rows={data.history.filter((h: any) => h.action === 'year_close')} /></div>
    </div>}
  </>;
}
