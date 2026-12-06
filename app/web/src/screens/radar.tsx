// RD01 Compliance Radar (AI-12): limits the business is close to crossing, before they are crossed: turnover limits for
// e-invoicing, the 30-day IRP rule, TDS on goods, tax audit and composition; TDS limits per supplier; MSME 45 days;
// invoices waiting for an IRN; e-way bills about to expire.
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { csv, ExportMenu } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const LV: Record<string, [string, string]> = { error: ['Act Now', 'bad'], warn: ['Watch', 'warn'], ok: ['Clear', 'ok'] };
const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
const crore = (n: number) => n >= 1e7 ? '₹' + (Math.round(n / 1e5) / 100).toLocaleString('en-IN') + ' cr' : n >= 1e5 ? '₹' + (Math.round(n / 1e3) / 100).toLocaleString('en-IN') + ' lakh' : inr(n);

export function Radar({ go }: Ctx) {
  const { data: r, err } = useLoad<any>('/api/radar');
  const [open, setOpen] = useState<string>(''); const [showOk, setShowOk] = useState(true);
  const list = (r?.signals || []).filter((s: any) => showOk || s.level !== 'ok');
  const exp = () => r && csv(`Compliance radar ${r.on}`, [['Status', 'Area', 'Watch', 'Details', 'Law', 'Now', 'Limit'], ...r.signals.map((s: any) => [LV[s.level][0], s.area, s.title, s.detail, s.law, s.now, s.limit])]);
  return <div>
    <div className="path">GST › Compliance › <b>Compliance Radar</b></div>
    <div className="ph"><div><h1>Compliance Radar</h1><p>Limits this business is close to crossing, so you can act before they apply: turnover limits for e-invoicing, the 30-day IRP rule, TDS on goods, tax audit and composition; each supplier's TDS limit; micro and small suppliers near 45 days; invoices waiting for an IRN; e-way bills about to expire.</p></div>
      <div className="tools"><ExportMenu run={exp} disabled={!r} /></div></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Act Now</span><b className={r.counts.error ? 'neg-t' : ''}>{r.counts.error}</b></div><div className="cd"><span>Watch</span><b>{r.counts.warn}</b></div>
        <div className="cd"><span>Clear</span><b>{r.counts.ok}</b></div>
        <div className="cd"><span>Turnover {r.fy.label} So Far</span><b>{crore(r.turnover.ytd)}</b><small className="note">On pace for {crore(r.turnover.pace)} · last year {crore(r.turnover.prev)}</small></div></div>
      <div className="cd"><div className="foot"><span className="note">As on {ddmmyyyy(r.on)}. Turnover is sales net of credit notes in these books; set last year's turnover in Settings, GST if the books do not have it.</span><span className="r"></span>
        <label className="chkl"><input type="checkbox" checked={showOk} onChange={e => setShowOk(e.target.checked)} />Show Clear</label></div>
        <div className="rd-list">{list.map((s: any) => { const pct = s.limit ? Math.min(100, Math.round(s.now / s.limit * 100)) : null; return <div key={s.code} className={'rd-i ' + s.level}>
          <div className="rd-h"><span className={'pill ' + LV[s.level][1]}>{LV[s.level][0]}</span><b>{s.title}</b><small>{s.area} · {s.law}</small><span className="r"></span>
            {s.rows.length > 0 && <button className="btn t" onClick={() => setOpen(open === s.code ? '' : s.code)}>{open === s.code ? 'Hide' : `Show ${s.rows.length}`}</button>}
            {s.go && <button className="btn t" onClick={() => go(s.go)}>Open</button>}</div>
          <p>{s.detail}</p>
          {pct != null && <div className="rd-m" title={`${inr(s.now)} of ${inr(s.limit)}`}><i className={LV[s.level][1]} style={{ width: pct + '%' }} /><em /><span>{crore(s.now)} of {crore(s.limit)} ({pct}%)</span></div>}
          {open === s.code && <div className="tw"><table className="rp"><tbody>{s.rows.map((x: any, k: number) => <tr key={k}><td>{x.name}</td><td className="wr">{x.note}</td></tr>)}</tbody></table></div>}
        </div>; })}</div>
      </div></div>}
  </div>;
}
