// MC01 Close the Month (AI-21): the month's close checklist; Run the Routine does the safe steps (bank auto-match, recurring
// journals, depreciation); accruals and the close itself wait for a person; AI writes a close note for the owner.
import { useState } from 'react';
import { useLoad, send } from '../lib/ui';
import { plain } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('en-CA').slice(0, 7); };
const ST: Record<string, [string, string]> = { done: ['Done', 'ok'], todo: ['To do', 'bad'], warn: ['Check', 'warn'], na: ['Not needed', 'mute'] };
const monthName = (m: string) => { const [y, mm] = m.split('-'); return new Date(Date.UTC(+y, +mm - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };

export function CloseMonth({ toast, go }: Ctx) {
  const [month, setMonth] = useState(lastMonth());
  const { data: r, err, reload } = useLoad<any>(/^\d{4}-\d{2}$/.test(month) ? `/api/close/${month}` : null);
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState(''); const [amt, setAmt] = useState<Record<string, string>>({}); const [note, setNote] = useState('');
  const [memo, setMemo] = useState<any>(null);
  const memoNow = memo || r?.memo;
  const run = async (what: string, fn: () => Promise<any>) => { setMsg(''); setBusy(what); try { await fn(); reload(); } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  const routine = () => run('run', async () => { const x = await send('POST', `/api/close/${month}/run`); const bad = x.done.filter((d: any) => d.error);
    toast(x.done.length ? `${x.done.length - bad.length} step${x.done.length - bad.length === 1 ? '' : 's'} done${bad.length ? `, ${bad.length} failed` : ''}` : 'Nothing to run'); if (bad.length) setMsg(bad.map((d: any) => `${d.title}: ${d.error}`).join(' · ')); });
  const approve = (t: any) => run(t.key, async () => { const x = await send('POST', `/api/close/${month}/do`, { key: t.key, amount: amt[t.key] ? Number(amt[t.key]) : undefined });
    toast(x.result.voucher ? `Posted ${x.result.voucher}${x.result.reversal ? `, reversal ${x.result.reversal}` : ''}` : 'Done'); });
  const close = () => run('close', async () => { await send('POST', `/api/close/${month}/close`, { note }); toast(`${monthName(month)} closed and locked`); setNote(''); });
  const writeMemo = () => run('memo', async () => { const x = await send('POST', `/api/close/${month}/memo`); setMemo(x.memo); });
  const open = r ? r.tasks.filter((t: any) => t.state === 'todo' && t.key !== 'lock').length : 0;
  const auto = r ? r.tasks.filter((t: any) => t.action?.kind === 'auto' && t.state !== 'done').length : 0;
  const areas = r ? [...new Set(r.tasks.map((t: any) => t.area))] as string[] : [];

  return <div>
    <div className="path">Accounting › Period › <b>Close the Month</b></div>
    <div className="ph"><div><h1>Close the Month</h1><p>Everything the books need before a month is locked. Run the Routine does the safe steps on its own; accruals and the close wait for you.</p></div>
      <div className="tools"><input className="in" type="month" aria-label="Month" value={month} onChange={e => { setMonth(e.target.value); setMemo(null); }} /></div></div>
    {err && <div className="cd empty">{err}</div>}
    {msg && <ul className="errs"><li>{msg}</li></ul>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>{monthName(month)}</span><b>{r.status === 'closed' ? 'Closed' : 'Open'}</b></div>
        <div className="cd"><span>Done</span><b>{r.counts.done}</b></div><div className="cd"><span>To do</span><b className={r.counts.todo ? 'neg-t' : ''}>{r.counts.todo}</b></div><div className="cd"><span>To check</span><b>{r.counts.warn}</b></div></div>
      <div className="split nt-split">
        <div className="cd"><h2 data-sn="1">Checklist</h2>
          <div className="tw"><table className="rp"><thead><tr><th>Step</th><th>Where It Stands</th><th>State</th><th></th></tr></thead>
            <tbody>{areas.map(a => [<tr key={a} className="grp"><td colSpan={4}><b>{a}</b></td></tr>,
              ...r.tasks.filter((t: any) => t.area === a).map((t: any) => <tr key={t.key}>
                <td className="wr">{t.title}</td><td className="wr">{t.detail}</td><td><span className={'pill ' + ST[t.state][1]}>{ST[t.state][0]}</span></td>
                <td className="num">{r.status !== 'closed' && t.action?.kind === 'approve' && t.key.startsWith('accrual:') && t.state !== 'done'
                  ? <span className="mc-act"><input className="in num" aria-label={`Amount for ${t.title}`} placeholder={plain(t.amount)} value={amt[t.key] || ''} onChange={e => setAmt({ ...amt, [t.key]: e.target.value })} />
                      <button className="btn" disabled={!!busy} onClick={() => approve(t)}>{busy === t.key ? '…' : t.action.label}</button></span>
                  : t.go && !['done', 'na'].includes(t.state) && t.key !== 'lock' ? <button className="btn" onClick={() => go(t.go)}>Open {t.go}</button> : null}</td></tr>)])}</tbody></table></div>
          {r.status !== 'closed' ? <>
            {open > 0 && <label className="fld fl w cd-pad"><span>Reason to Close With Steps Open</span><input className="in" maxLength={500} value={note} onChange={e => setNote(e.target.value)} /></label>}
            <div className="foot"><button className="btn" disabled={!!busy || !auto} onClick={routine}>{busy === 'run' ? 'Running…' : `Run the Routine${auto ? ` (${auto})` : ''}`}</button><span className="r"></span>
              <button className="btn p" disabled={!!busy || (open > 0 && !note.trim())} onClick={close}>{busy === 'close' ? 'Closing…' : 'Close and Lock'}</button></div></>
            : <p className="note cd-pad">Closed{r.closed_by ? ` by ${r.closed_by}` : ''} on {r.closed_at}. Entries up to {r.to.split('-').reverse().join('-')} are locked (PC02).</p>}
        </div>

        <div className="cd"><h2 data-sn="2">Close Note</h2>
          {memoNow ? <div className="cd-pad"><p><b>{memoNow.headline}</b></p>
            {memoNow.open?.length > 0 && <><h3>Still Open</h3><ol className="na-points">{memoNow.open.map((o: any, i: number) => <li key={i}><b>{o.step}</b> ({o.who}): {o.why}</li>)}</ol></>}
            {memoNow.done?.length > 0 && <><h3>Done</h3><ul className="na-points">{memoNow.done.map((d: string, i: number) => <li key={i}>{d}</li>)}</ul></>}
            {memoNow.risks?.length > 0 && <><h3>Risks</h3><ul className="na-points">{memoNow.risks.map((d: string, i: number) => <li key={i}>{d}</li>)}</ul></>}</div>
            : <p className="note cd-pad">{r.ai.ready ? 'A short note for the owner on what is done, what is open and who should act.' : r.ai.reason}</p>}
          <div className="foot"><span className="r"></span><button className="btn" disabled={!!busy || !r.ai.ready} onClick={writeMemo}>{busy === 'memo' ? 'Writing…' : memoNow ? 'Write Again' : 'Write Close Note'}</button></div>
          {r.actions?.length > 0 && <><h3 className="cd-pad">Done This Month</h3><ul className="na-points">{r.actions.slice().reverse().slice(0, 15).map((a: any, i: number) => <li key={i}>
            {new Date(a.at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}: {a.kind === 'close' ? 'Month closed' : a.kind === 'reopen' ? `Month reopened (${a.why})` : a.kind === 'accrual' ? `Accrued ${a.name} ₹${plain(a.amount)} (${a.voucher})`
              : a.error ? `${a.key}: ${a.error}` : a.voucher ? `${a.key === 'depreciation' ? 'Depreciation' : a.key} ${a.voucher}` : a.matched != null ? `Bank auto-match: ${a.matched} matched` : a.made != null ? `Recurring journals: ${a.made} posted` : a.key}</li>)}</ul></>}
        </div>
      </div></div>}
  </div>;
}
