// DB01 Day Book: every voucher of the period, with its lines. Click a voucher to open it.
import { useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, plain, csv } from '../lib/report';
import { openVoucher } from './voucher';
import type { Ctx } from '../shell/Shell';

const TYPES = [['', 'All types'], ['contra', 'Contra'], ['payment', 'Payment'], ['receipt', 'Receipt'], ['journal', 'Journal'], ['sales', 'Sales'], ['purchase', 'Purchase'], ['creditnote', 'Credit Note'], ['debitnote', 'Debit Note'], ['revjournal', 'Reversing Journal'], ['memo', 'Memorandum']];
export function DayBook({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [type, setType] = useState(''); const [detail, setDetail] = useState(true);
  const { data, err } = useLoad<any>(ready ? `/api/reports/daybook?${qs}&type=${type}` : null);
  const exp = () => csv(`Day Book ${p.from} to ${p.to}`, [['Date', 'Voucher No', 'Type', 'Status', 'Ledger', 'Debit', 'Credit', 'Narration'],
    ...(data?.vouchers || []).flatMap((v: any) => v.lines.map((l: any, i: number) => [ddmmyyyy(v.date), v.number, v.type, v.status, l.ledger, l.dr || '', l.cr || '', i ? '' : v.narration]))]);
  return <>
    <div className="path">Reports › Books › <b>Day Book</b></div>
    <div className="ph"><div><h1>Day Book</h1><p>{data ? `${data.totals.count} vouchers · ${ddmmyyyy(data.from)} to ${ddmmyyyy(data.to)}` : 'Loading…'}</p></div>
      <PeriodBar p={p} setP={setP} onCsv={exp}>
        <label className="rp-d"><span>Type</span><select className="in" value={type} onChange={e => setType(e.target.value)}>{TYPES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="chkl" style={{ alignSelf: 'center' }}><input type="checkbox" checked={detail} onChange={e => setDetail(e.target.checked)} />Show lines</label>
      </PeriodBar></div>
    {err && <p className="msg bad">{err}</p>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Particulars</th><th>Type</th><th>Voucher No.</th><th className="num">Debit ₹</th><th className="num">Credit ₹</th></tr></thead>
      <tbody>{data?.vouchers.map((v: any) => { const amt = v.lines.reduce((a: number, l: any) => a + l.dr, 0); const off = v.status === 'cancelled' || v.is_optional;
        return [<tr key={v.id} className="click grp" onClick={() => openVoucher(v.id, v.base_type, go)} style={off ? { opacity: .6 } : undefined}>
          <td>{ddmmyyyy(v.date)}</td><td>{v.party || v.lines[0]?.ledger}{v.status === 'cancelled' && <> <span className="pill bad">Cancelled</span></>}{v.is_optional && <> <span className="pill info">Optional</span></>}{v.narration && <small>{v.narration}</small>}</td>
          <td>{v.type}</td><td className="code">{v.number}</td><td className="num">{plain(amt)}</td><td className="num">{plain(amt)}</td></tr>,
          ...(detail ? v.lines.map((l: any, i: number) => <tr key={v.id + i} className="rl"><td></td><td className="sub">{l.ledger}</td><td></td><td></td><td className="num">{plain(l.dr)}</td><td className="num">{plain(l.cr)}</td></tr>) : [])]; })}
        {data && !data.vouchers.length && <tr><td colSpan={6} className="empty">No vouchers in this period.</td></tr>}</tbody>
      {data && <tfoot><tr className="tot"><td></td><td>Total ({data.totals.count} vouchers; cancelled and optional left out)</td><td></td><td></td><td className="num">{plain(data.totals.debit)}</td><td className="num">{plain(data.totals.credit)}</td></tr></tfoot>}</table></div></div>
  </>;
}
