// SPL1 Split Company by Year (PLT-20): a new company from a closed year; the old one stays as the archive.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function SplitCompany({ go, toast }: Ctx) {
  const [at, setAt] = useState(''); const [name, setName] = useState(''); const [done, setDone] = useState<any>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const { data: d, err } = useLoad<any>(`/api/company/split${at ? '?at=' + at : ''}`);
  const plan = d?.plan;
  const run = async () => {
    setMsg(''); setBusy(true);
    try { const r = await send('POST', '/api/company/split', { at, name: name || undefined }); setDone(r); toast(`${r.name} made`); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const open = async () => { try { await send('POST', '/api/session/company', { company_id: done.company_id }); location.reload(); } catch (e: any) { toast(e.message); } };
  return <div>
    <div className="path">Accounting › Period › <b>Split Company by Year</b></div>
    <div className="ph"><div><h1>Split Company by Year</h1><p>Start a new company from the year after a closed year. It gets all masters and settings, every entry after the split date, and as openings: each ledger's closing balance (profit of the earlier years in Profit &amp; Loss A/c), each party's pending bills with their due dates, and stock by item, godown and batch. This company is not changed and stays as the archive of the earlier years.</p></div></div>
    {err && <div className="cd empty">{err}</div>}
    {d && !done && <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Split At</h2><div className="fg">
      <label className="fld"><span>Year End</span><select className="in" value={at} onChange={e => { setAt(e.target.value); setName(''); }}><option value="">Choose…</option>
        {d.years.map((y: any) => <option key={y.ends_on} value={y.ends_on}>{ddmmyyyy(y.ends_on)} (end of {y.label}{y.status === 'closed' ? ', closed' : ''})</option>)}</select></label>
      {plan && <label className="fld"><span>New Company Name</span><input className="in" value={name || plan.name} onChange={e => setName(e.target.value)} /></label>}</div>
      {plan && <><div className="tw"><table className="rp"><tbody>{plan.checks.map((c: any) => <tr key={c.label}><td><span className={'pill ' + (c.ok ? 'ok' : 'bad')}>{c.ok ? 'Yes' : 'No'}</span></td><td><b>{c.label}</b><small>{c.detail}</small></td></tr>)}</tbody></table></div>
        <p className="note cd-pad">The new company starts on {ddmmyyyy(plan.starts)} with {plan.after} entries made after the split date.{plan.foreign_currency_ledgers ? ` ${plan.foreign_currency_ledgers} foreign currency ledger(s) open in rupees only.` : ''}</p></>}
      {msg && <ul className="errs"><li>{msg}</li></ul>}
      <div className="foot"><span className="r"></span><button className="btn" onClick={() => go('PC01')}>Year-End Close</button><button className="btn p" disabled={!plan?.ready || busy} onClick={run}>{busy ? 'Making…' : 'Make New Company'}</button></div></div></div></div>}
    {done && <div className="cd"><h2 data-sn="2">{done.name}</h2><dl className="kv"><dt>Starts on</dt><dd>{ddmmyyyy(done.starts)}</dd><dt>Pending bills carried</dt><dd>{done.bills} (net ₹{f2(done.bills_total)})</dd>
      <dt>Stock lines carried</dt><dd>{done.stock_lines} worth ₹{f2(done.stock_value)}</dd></dl>
      <div className="foot"><span className="r"></span><button className="btn p" onClick={open}>Open the New Company</button></div></div>}
  </div>;
}
