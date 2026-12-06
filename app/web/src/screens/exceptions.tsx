// EX01 Exceptions: checks to run before closing a month or handing books to the CA. Click a finding to open what needs fixing.
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, csv } from '../lib/report';
import { openVoucher } from './voucher';
import { openLedger } from './ledgerreport';
import type { Ctx } from '../shell/Shell';

const SEV: Record<string, [string, string]> = { high: ['bad', 'Important'], medium: ['warn', 'Check'], low: ['info', 'Tidy up'] };
export function Exceptions({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [open, setOpen] = useState<Record<string, boolean>>({});
  const { data: r, err } = useLoad<any>(ready ? `/api/reports/exceptions?${qs}` : null);
  const exp = () => r && csv(`Exceptions ${p.from} to ${p.to}`, [['Check', 'Severity', 'Item', 'Detail'], ...r.checks.flatMap((c: any) => c.items.map((i: any) => [c.title, c.severity, i.label, i.detail]))]);
  const act = (i: any) => i.voucher_id ? openVoucher(i.voucher_id, i.base_type, go) : i.ledger_id ? openLedger(i.ledger_id, go) : null;
  return <>
    <div className="path">Reports › Books › <b>Exceptions</b></div>
    <div className="ph"><div><h1>Exceptions and Data Checks</h1><p>{r ? <>{ddmmyyyy(r.from)} to {ddmmyyyy(r.to)} · {r.summary.issues ? <span className="pill warn">{r.summary.issues} items to look at</span> : <span className="pill ok">All clear</span>} · {r.summary.clean} of {r.summary.total} checks clean</> : 'Checking…'}</p></div>
      <PeriodBar p={p} setP={setP} onCsv={exp} /></div>
    {err && <p className="msg bad">{err}</p>}
    {r && <div className="cd"><div className="tw"><table className="rp"><tbody>
      {r.checks.map((c: any) => [<tr key={c.key} className={'grp' + (c.items.length ? ' click' : '')} onClick={() => c.items.length && setOpen({ ...open, [c.key]: !open[c.key] })}>
        <td style={{ width: 28 }}>{c.items.length ? <span className={'pill ' + SEV[c.severity][0]}>{c.items.length}</span> : <span className="pill ok">✓</span>}</td>
        <td>{c.items.length ? (open[c.key] ? '▾ ' : '▸ ') : ''}{c.title}<small style={{ fontWeight: 400 }}>{c.why}</small></td><td className="num">{c.items.length ? SEV[c.severity][1] : 'Clean'}</td></tr>,
        ...(open[c.key] ? c.items.map((i: any, n: number) => <tr key={c.key + n} className={'rl' + (i.voucher_id || i.ledger_id ? ' click' : '')} onClick={() => act(i)}><td></td><td>{i.label}<small>{i.detail}</small></td><td className="num note">{i.voucher_id ? 'Open voucher' : i.ledger_id ? 'Open ledger' : ''}</td></tr>) : [])])}
    </tbody></table></div></div>}
  </>;
}
