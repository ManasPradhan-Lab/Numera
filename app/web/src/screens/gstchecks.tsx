// GQ01 GST Checks: before filing, everything that would make a return wrong or be rejected: GSTINs that fail the
// check character, party and item masters that do not fit, and entries that the returns would miss or double count.
import { useState } from 'react';
import { useLoad } from '../lib/ui';
import { usePeriod, PeriodBar, csv } from '../lib/report';
import { openVoucher } from './voucher';
import { openInvoicePrint } from './invoice';
import type { Ctx } from '../shell/Shell';

export function GstChecks({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [only, setOnly] = useState('');
  const { data: r, err } = useLoad<any>(ready ? `/api/gst/checks?${qs}` : null);
  const shown = (r?.checks || []).filter((k: any) => k.rows.length && (!only || k.level === only || k.area === only));
  const open = (x: any) => x.inv ? openInvoicePrint(x.id, go) : x.bt ? openVoucher(x.id, x.bt, go) : x.go && go(x.go);
  const exp = () => r && csv(`GST checks ${r.from} to ${r.to}`, [['Check', 'Level', 'Reference', 'Name', 'Detail'],
    ...r.checks.flatMap((k: any) => k.rows.map((x: any) => [k.title, k.level === 'error' ? 'Fix before filing' : 'Review', x.ref, x.name, x.detail]))]);
  return <>
    <div className="path">GST › Returns › <b>GST Checks</b></div>
    <div className="ph"><div><h1>GST Checks</h1><p>Run this before filing GSTR-1 and GSTR-3B. GSTINs are tested offline (format, state code and check character); whether a GSTIN is active on the portal needs a GST Suvidha Provider and is not checked yet.</p></div>
      <PeriodBar p={p} setP={setP} onCsv={exp} /></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="cd"><div className="tabs">{[['', `All (${r.errors + r.warnings})`], ['error', `Fix before filing (${r.errors})`], ['warn', `Review (${r.warnings})`], ['Masters', 'Masters'], ['Entries', 'Entries'], ['Notices', 'Notices']].map(([k, n], ti) =>
        <button data-sn={'T' + (ti + 1)} key={k} className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>{n}</button>)}</div>
        <div className="tw"><table className="rp"><thead><tr><th>Check</th><th>Area</th><th>Result</th></tr></thead>
          <tbody>{r.checks.map((k: any) => <tr key={k.code}><td>{k.title}</td><td>{k.area}</td>
            <td>{k.rows.length ? <span className={'pill ' + (k.level === 'error' ? 'bad' : 'warn')}>{k.rows.length} {k.level === 'error' ? 'to fix' : 'to review'}</span> : <span className="pill ok">Clear</span>}</td></tr>)}</tbody></table></div>
        {r.clean && <p className="note">Nothing found for {r.period}.</p>}</div>
      {shown.map((k: any) => <div key={k.code} className="cd"><h2 data-sn="1">{k.title} <span className={'pill ' + (k.level === 'error' ? 'bad' : 'warn')}>{k.rows.length}</span></h2>
        <p className="note">{k.fix}</p>
        <div className="tw"><table className="rp"><thead><tr><th>Reference</th><th>Name</th><th>Detail</th></tr></thead>
          <tbody>{k.rows.map((x: any, i: number) => <tr key={i} className={x.inv || x.bt || x.go ? 'click' : undefined} onClick={() => open(x)}>
            <td className="code">{x.ref}</td><td>{x.name}</td><td>{x.detail}</td></tr>)}</tbody></table></div></div>)}
    </div>}
  </>;
}
