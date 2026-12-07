// JB01 Job Costing (ACC-19): each job's cost to date against its budget, billing against the contract value, and profit.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv, ExportMenu, inr } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number | null) => n == null ? '' : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA');

export function JobCosting({ toast, go }: Ctx) {
  const [show, setShow] = useState<'open' | 'closed' | 'all'>('open'); const [open, setOpen] = useState(''); const [closing, setClosing] = useState<{ id: string; on: string } | null>(null);
  const { data: jobs, err, reload } = useLoad<any[]>('/api/jobs');
  const { data: d } = useLoad<any>(open ? `/api/cost-centres/${open}/entries?from=2000-01-01&to=2999-12-31` : null);
  const list = (jobs || []).filter(j => show === 'all' || j.status === show);
  const sum = (k: string) => list.reduce((a, j) => a + (j[k] || 0), 0);
  const setStatus = async (id: string, status: string, on?: string) => { try { await send('POST', `/api/jobs/${id}/status`, { status, on }); toast(status === 'closed' ? 'Job closed' : 'Job reopened'); setClosing(null); reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => csv('Job costing ' + today(), [['Job', 'Customer', 'Status', 'Contract value', 'Budget', 'Cost', 'Budget used %', 'Billed', 'To bill', 'Profit', 'Margin %'],
    ...list.map(j => [j.name, j.customer || '', j.status, j.value ?? '', j.budget ?? '', j.cost, j.budget_used ?? '', j.income, j.to_bill ?? '', j.profit, j.margin ?? ''])]);
  return <div>
    <div className="path">Accounting › Planning › <b>Job Costing</b></div>
    <div className="ph"><div><h1>Job Costing</h1><p>Cost to date against the budget and billing against the contract value, for every cost centre marked as a job. Cost includes material and labour held as work in progress. Book to a job by picking it on voucher lines or on the invoice.</p></div>
      <div className="tools rp-bar"><button className="btn" onClick={() => go('CC01')}>New Job</button><ExportMenu run={exp} disabled={!list.length} /></div></div>
    <div className="cd"><div className="tabs">{([['open', 'Open'], ['closed', 'Closed'], ['all', 'All']] as const).map(([k, n], ti) => <button data-sn={'T' + (ti + 1)} key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{n}</button>)}</div></div>
    {err && <div className="cd empty">{err}</div>}
    {jobs && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Jobs</span><b>{list.length}</b></div><div className="cd"><span>Cost to date</span><b>₹{f2(sum('cost'))}</b></div>
        <div className="cd"><span>Billed</span><b>₹{f2(sum('income'))}</b></div><div className="cd"><span>Profit to date</span><b>₹{inr(sum('profit'))}</b></div></div>
      <div className="cd">{list.length ? <div className="tw"><table className="rp"><thead><tr><th>Job</th><th className="num">Contract ₹</th><th className="num">Budget ₹</th><th className="num">Cost ₹</th><th className="num">Used</th><th className="num">Billed ₹</th><th className="num">To Bill ₹</th><th className="num">Profit ₹</th><th className="num">Margin</th><th></th></tr></thead>
        <tbody>{list.map(j => [<tr key={j.id} className="click" onClick={() => setOpen(open === j.id ? '' : j.id)}>
          <td><b>{j.name}</b><small>{[j.customer, j.starts_on && 'from ' + ddmmyyyy(j.starts_on), j.status === 'closed' && 'closed ' + ddmmyyyy(j.closed_on)].filter(Boolean).join(' · ')}</small>
            {j.flags.map((f: string) => <small key={f}><span className={'pill ' + (/over budget|more than/.test(f) ? 'bad' : 'warn')}>{f}</span></small>)}</td>
          <td className="num">{f2(j.value)}</td><td className="num">{f2(j.budget)}</td><td className="num">{f2(j.cost)}</td><td className="num">{j.budget_used != null ? j.budget_used + '%' : ''}</td>
          <td className="num">{f2(j.income)}</td><td className="num">{f2(j.to_bill)}</td><td className="num">{inr(j.profit)}</td><td className="num">{j.margin != null ? j.margin + '%' : ''}</td>
          <td className="row-act">{j.status === 'open' ? <button className="btn t" onClick={e => { e.stopPropagation(); setClosing({ id: j.id, on: today() }); }}>Close Job</button>
            : <button className="btn t" onClick={e => { e.stopPropagation(); setStatus(j.id, 'open'); }}>Reopen</button>}</td></tr>,
          closing && closing.id === j.id && <tr key={j.id + "c"}><td colSpan={10}><div className="foot"><span>Close {j.name} from</span><DateInput className="in" value={closing.on} onChange={e => setClosing({ id: j.id, on: e.target.value })} />
            <span className="note">Nothing can be booked to it after this date until it is reopened.</span><span className="r"></span><button className="btn" onClick={() => setClosing(null)}>Keep Open</button><button className="btn p" onClick={() => setStatus(j.id, "closed", closing.on)}>Close Job</button></div></td></tr>,
          open === j.id && d && <tr key={j.id + 'd'}><td colSpan={10}><table className="rp"><thead><tr><th>Date</th><th>Voucher</th><th>Ledger</th><th className="num">Debit ₹</th><th className="num">Credit ₹</th></tr></thead>
            <tbody>{d.entries.length ? d.entries.map((e: any, k: number) => <tr key={k}><td>{ddmmyyyy(e.date)}</td><td className="code">{e.number}</td><td>{e.ledger}</td><td className="num">{f2(e.dr || null)}</td><td className="num">{f2(e.cr || null)}</td></tr>)
              : <tr><td colSpan={5} className="empty">Nothing booked to this job yet.</td></tr>}</tbody></table></td></tr>])}</tbody></table></div>
        : <p className="note cd-pad">{show === 'open' ? 'No open jobs.' : 'No jobs here.'} Mark a cost centre as a job in <button className="lnk" onClick={() => go('CC01')}>Cost Centres</button>.</p>}</div>
    </div>}
  </div>;
}
