// PF01 Pre-filing Audit (AI-09): before GSTR-1 or GSTR-3B, every check for the month with a verdict, what each problem
// means and how to fix it: one click where Numera can do it, otherwise the screen to open.
import { useState } from 'react';
import { useLoad, send } from '../lib/ui';
import { csv, ExportMenu } from '../lib/report';
import { openInvoicePrint } from './invoice';
import type { Ctx } from '../shell/Shell';

const lastMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('en-CA').slice(0, 7); };
const LV: Record<string, [string, string]> = { error: ['Must Fix', 'bad'], warn: ['Review', 'warn'], info: ['Note', 'info'] };
const VERDICT: Record<string, [string, string, string]> = {
  ready: ['Ready to file', 'ok', 'No problem found. File the return and mark it done on the Compliance Calendar.'],
  review: ['Review first', 'warn', 'Nothing blocks filing, but look at each point below before you file.'],
  not_ready: ['Not ready', 'bad', 'Fix the points marked Must Fix before filing: the return would be wrong or the buyer or you would lose credit.'] };

export function PreFiling({ toast, go }: Ctx) {
  const [period, setPeriod] = useState(lastMonth()); const [ret, setRet] = useState<'gstr1' | 'gstr3b'>('gstr1'); const [open, setOpen] = useState('');
  const { data: r, err, reload } = useLoad<any>(`/api/gst/audit?period=${period}&ret=${ret}`);
  const act = async (a: any) => { if (a.go) return go(a.go);
    try { const x = await send('POST', a.post, a.body); const bad = x.results?.find((y: any) => !y.ok);
      toast(x.updated != null ? `${x.updated} item${x.updated === 1 ? '' : 's'} updated` : x.results ? `${x.results.filter((y: any) => y.ok).length} IRN generated${bad ? `; not done: ${bad.error}` : ''}` : 'Done'); reload(); } catch (e: any) { toast(e.message); } };
  const exp = () => r && csv(`Pre-filing audit ${r.ret} ${r.period}`, [['Status', 'Area', 'Check', 'Reference', 'Name', 'Detail'], ...r.issues.flatMap((i: any) => i.rows.length ? i.rows.map((x: any) => [LV[i.level][0], i.area, i.title, x.ref, x.name, x.detail]) : [[LV[i.level][0], i.area, i.title, '', '', i.fix]])]);
  const v = r && VERDICT[r.verdict];
  return <div>
    <div className="path">GST › Returns › <b>Pre-filing Audit</b></div>
    <div className="ph"><div><h1>Pre-filing Audit</h1><p>Run this before filing GSTR-1 or GSTR-3B. It brings together the GST checks and checks every invoice of the month: the rate against the rate in force for its HSN, the IRN, gaps in numbers, entries made after last month's return, GSTR-2B for credit, and a comparison with last month.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Month</span><input className="in" type="month" value={period} onChange={e => e.target.value && setPeriod(e.target.value)} /></label><ExportMenu run={exp} disabled={!r} /></div></div>
    <div className="cd"><div className="tabs">{([['gstr1', 'GSTR-1'], ['gstr3b', 'GSTR-3B']] as const).map(([k, n], ti) => <button data-sn={'T' + (ti + 1)} key={k} className={ret === k ? 'on' : ''} onClick={() => setRet(k)}>{n}</button>)}</div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Verdict for {ret === 'gstr1' ? 'GSTR-1' : 'GSTR-3B'} · {r.period}</span><b><span className={'pill ' + v[1]}>{v[0]}</span></b><small className="note">{v[2]}</small></div>
        <div className="cd"><span>Must Fix</span><b className={r.errors ? 'neg-t' : ''}>{r.errors}</b></div><div className="cd"><span>Review</span><b>{r.warnings}</b></div></div>
      <div className="cd"><div className="rd-list">{r.issues.map((i: any) => <div key={i.code} className={'rd-i ' + i.level}>
        <div className="rd-h"><span className={'pill ' + LV[i.level][1]}>{LV[i.level][0]}</span><b>{i.title}</b><small>{i.area}{i.rows.length ? ` · ${i.rows.length}` : ''}</small><span className="r"></span>
          {i.rows.length > 0 && <button className="btn t" onClick={() => setOpen(open === i.code ? '' : i.code)}>{open === i.code ? 'Hide' : 'Show'}</button>}
          {i.actions.map((a: any) => <button key={a.label} className={'btn t'} onClick={() => act(a)}>{a.label}</button>)}</div>
        <p>{i.fix}</p>
        {open === i.code && <div className="tw"><table className="rp"><tbody>{i.rows.map((x: any, k: number) => <tr key={k} className={x.inv || x.go ? 'click' : undefined} onClick={() => x.inv ? openInvoicePrint(x.id, go) : x.go && go(x.go)}>
          <td className="code">{x.ref}</td><td>{x.name}</td><td className="wr">{x.detail}</td></tr>)}</tbody></table></div>}
      </div>)}</div></div></div>}
  </div>;
}
