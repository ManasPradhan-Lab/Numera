// RE01 Recurring and Deferred Entries (ACC-12): journals posted on a schedule, and prepaid expenses or income received
// in advance spread over months.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { openVoucher } from './voucher';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const f2 = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const FREQ: Record<string, string> = { monthly: 'Monthly', quarterly: 'Quarterly', half_yearly: 'Half-yearly', yearly: 'Yearly' };
const ST: Record<string, string> = { active: 'ok', paused: 'warn', ended: 'mute' };
const blankLine = () => ({ ledger_id: '', dr: '', cr: '' });

export function RecurJournals({ toast, go }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/recurring-journals');
  const { data: leds } = useLoad<any[]>('/api/ledgers');
  const [kind, setKind] = useState<'recurring' | 'deferral'>('recurring'); const [err, setErr] = useState('');
  const [f, setF] = useState<any>({ name: '', type: 'journal', frequency: 'monthly', day: '1', start_date: today(), end_date: '', total_runs: '', narration: '', lines: [blankLine(), blankLine()], side: 'expense', total: '', months: '12', pl_ledger_id: '', bs_ledger_id: '' });
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const setLine = (i: number, k: string, v: string) => setF({ ...f, lines: f.lines.map((l: any, j: number) => j === i ? { ...l, [k]: v } : l) });
  const run = async (fn: () => Promise<any>, msg: (x: any) => string) => { try { setErr(''); const x = await fn(); toast(msg(x)); reload(); return x; } catch (e: any) { setErr(e.message); } };
  const create = () => run(() => send('POST', '/api/recurring-journals', { ...f, kind }), x => `Saved: first entry on ${ddmmyyyy(x.next_date)}`).then(x => x && setF({ ...f, name: '', total: '', lines: [blankLine(), blankLine()] }));
  const opts = (l: any[] | null | undefined) => l?.map(x => <option key={x.id} value={x.id}>{x.name}</option>);
  const dr = f.lines.reduce((a: number, l: any) => a + (Number(l.dr) || 0), 0), cr = f.lines.reduce((a: number, l: any) => a + (Number(l.cr) || 0), 0);
  return <div>
    <div className="path">Accounting › Planning › <b>Recurring and Deferred Entries</b></div>
    <div className="ph"><div><h1>Recurring and Deferred Entries</h1><p>Journals that repeat (depreciation, rent or salary provisions) are posted on their day each period. Amounts paid or received in advance (insurance, AMC, rent deposits used up monthly) are spread over the months they belong to. Entries are made on their own every hour, through the normal voucher rules.</p></div>
      <div className="tools"><button className="btn" onClick={() => run(() => send('POST', '/api/recurring-journals/run', {}), x => `${x.made.length} posted${x.failed.length ? `, ${x.failed.length} failed: ${x.failed[0].error}` : ''}`)}>Post Due Now</button></div></div>
    <div className="cd-stack">
      <div className="cd"><div className="tabs"><button data-sn="T1" className={kind === 'recurring' ? 'on' : ''} onClick={() => setKind('recurring')}>New Recurring Journal</button><button data-sn="T2" className={kind === 'deferral' ? 'on' : ''} onClick={() => setKind('deferral')}>New Prepaid or Advance Spread</button></div>
        <div className="fg">
          <label className="fld"><span>Name <i>*</i></span><input className="in" maxLength={100} value={f.name} onChange={set('name')} placeholder={kind === 'recurring' ? 'e.g. Furniture depreciation' : 'e.g. Shop insurance 2026-27'} /></label>
          {kind === 'recurring' ? <>
            <label className="fld"><span>Voucher</span><select className="in" value={f.type} onChange={set('type')}><option value="journal">Journal</option><option value="payment">Payment</option><option value="receipt">Receipt</option></select></label>
            <label className="fld"><span>How Often</span><select className="in" value={f.frequency} onChange={set('frequency')}>{Object.entries(FREQ).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <label className="fld"><span>Number of Times</span><input className="in" inputMode="numeric" value={f.total_runs} onChange={set('total_runs')} placeholder="Until stopped" /></label>
            <label className="fld"><span>End Date</span><DateInput className="in" value={f.end_date} onChange={set('end_date')} /></label></> : <>
            <label className="fld"><span>Kind</span><select className="in" value={f.side} onChange={set('side')}><option value="expense">Prepaid expense</option><option value="revenue">Income received in advance</option></select></label>
            <label className="fld"><span>Amount ₹ <i>*</i></span><input className="in num" inputMode="decimal" value={f.total} onChange={set('total')} /></label>
            <label className="fld"><span>Over Months <i>*</i></span><input className="in" inputMode="numeric" value={f.months} onChange={set('months')} /></label>
            <label className="fld"><span>{f.side === 'expense' ? 'Prepaid Ledger (asset)' : 'Advance Ledger (liability)'} <i>*</i></span><select className="in" value={f.bs_ledger_id} onChange={set('bs_ledger_id')}><option value="">Choose…</option>{opts(leds)}</select></label>
            <label className="fld"><span>{f.side === 'expense' ? 'Expense Ledger' : 'Income Ledger'} <i>*</i></span><select className="in" value={f.pl_ledger_id} onChange={set('pl_ledger_id')}><option value="">Choose…</option>{opts(leds)}</select></label></>}
          <label className="fld"><span>Day of Month</span><input className="in" inputMode="numeric" value={f.day} onChange={set('day')} /></label>
          <label className="fld"><span>Starts <i>*</i></span><DateInput className="in" value={f.start_date} onChange={set('start_date')} /></label>
          <label className="fld fl w"><span>Narration</span><input className="in" maxLength={300} value={f.narration} onChange={set('narration')} /></label>
        </div>
        {kind === 'recurring' && <div className="tw"><table className="lines"><thead><tr><th>Ledger</th><th className="num">Dr ₹</th><th className="num">Cr ₹</th></tr></thead>
          <tbody>{f.lines.map((l: any, i: number) => <tr key={i}><td><select className="in" value={l.ledger_id} onChange={e => setLine(i, 'ledger_id', e.target.value)} aria-label={`Ledger ${i + 1}`}><option value="">Choose…</option>{opts(leds)}</select></td>
            <td><input className="in num" inputMode="decimal" value={l.dr} onChange={e => setLine(i, 'dr', e.target.value)} aria-label={`Dr ${i + 1}`} /></td><td><input className="in num" inputMode="decimal" value={l.cr} onChange={e => setLine(i, 'cr', e.target.value)} aria-label={`Cr ${i + 1}`} /></td></tr>)}</tbody>
          <tfoot><tr className="tot"><td><button className="btn t" onClick={() => setF({ ...f, lines: [...f.lines, blankLine()] })}>Add Line</button></td><td className="num">{f2(dr)}</td><td className="num">{f2(cr)}</td></tr></tfoot></table></div>}
        {err && <ul className="errs"><li>{err}</li></ul>}
        <div className="foot"><span className="note">{kind === 'deferral' && Number(f.total) > 0 && Number(f.months) > 1 ? `₹${f2(Math.floor(Number(f.total) * 100 / Number(f.months)) / 100)} a month; the last month takes the rounding.` : ''}</span><span className="r"></span><button className="btn p" disabled={!f.name.trim()} onClick={create}>Save Schedule</button></div></div>
      <div className="cd"><h2 data-sn="1">Schedules</h2>{list?.length ? <div className="tw"><table className="rp"><thead><tr><th>Name</th><th>Entry</th><th>How Often</th><th>Next</th><th className="num">Done</th><th>Status</th><th>Last Entries</th><th></th></tr></thead>
        <tbody>{list.map(r => <tr key={r.id}><td><b>{r.name}</b><small>{r.kind === 'deferral' ? (r.template.side === 'expense' ? 'Prepaid expense' : 'Income in advance') + ` · ₹${f2(r.template.total)}` : 'Recurring'}</small></td>
          <td className="wr">{r.ledgers.map((l: any, k: number) => <div key={k}>{l.dr ? 'Dr' : 'Cr'} {l.name} {f2(l.dr || l.cr)}</div>)}</td><td>{FREQ[r.frequency]} · day {r.day}</td><td>{r.next_date ? ddmmyyyy(r.next_date) : ''}</td>
          <td className="num">{r.runs_done}{r.total_runs ? ` of ${r.total_runs}` : ''}</td><td><span className={'pill ' + ST[r.status]}>{r.status[0].toUpperCase() + r.status.slice(1)}</span></td>
          <td>{(r.runs || []).slice(0, 3).map((x: any, k: number) => x.error ? <small key={k} className="neg-t">{ddmmyyyy(x.for_date)}: {x.error}</small> : <button key={k} className="lnk" onClick={() => openVoucher(x.voucher_id, 'journal', go)}>{x.number}</button>)}</td>
          <td className="row-act">{r.status === 'active' && <button className="btn t" onClick={() => run(() => send('POST', `/api/recurring-journals/${r.id}/status`, { status: 'paused' }), () => 'Paused')}>Pause</button>}
            {r.status === 'paused' && <button className="btn t" onClick={() => run(() => send('POST', `/api/recurring-journals/${r.id}/status`, { status: 'active' }), () => 'Resumed')}>Resume</button>}
            {r.status !== 'ended' && <button className="btn t" onClick={() => run(() => send('POST', `/api/recurring-journals/${r.id}/status`, { status: 'ended' }), () => 'Ended')}>End</button>}</td></tr>)}</tbody></table></div>
        : <p className="note cd-pad">No schedules yet.</p>}</div>
    </div></div>;
}
