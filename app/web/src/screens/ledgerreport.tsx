// LR01 Ledger: one ledger's account for a period with opening, running balance and closing. Click an entry to open the voucher.
import { useMemo, useState } from 'react';
import { useLoad, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, plain, money, csv } from '../lib/report';
import { openVoucher } from './voucher';
import type { Ctx } from '../shell/Shell';

export const openLedger = (id: string, go: (c: string) => void) => { sessionStorage.setItem('nm_open_ledger', id); go('LR01'); };
export function LedgerReport({ go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod();
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const [id, setId] = useState(() => sessionStorage.getItem('nm_open_ledger') || ''); const [name, setName] = useState('');
  const byName = useMemo(() => new Map((ledgers || []).map(l => [l.name.toLowerCase(), l])), [ledgers]);
  const { data, err } = useLoad<any>(ready && id ? `/api/reports/ledger/${id}?${qs}` : null);
  const shown = name || (data?.ledger.name ?? '');
  const pick = (v: string) => { setName(v); const l = byName.get(v.trim().toLowerCase()); if (l) { setId(l.id); sessionStorage.setItem('nm_open_ledger', l.id); } };
  const exp = () => data && csv(`Ledger ${data.ledger.name} ${p.from} to ${p.to}`, [['Date', 'Particulars', 'Type', 'Voucher No', 'Debit', 'Credit', 'Balance'], ['', 'Opening balance', '', '', '', '', money(data.opening)],
    ...data.entries.map((e: any) => [ddmmyyyy(e.date), e.particulars, e.type, e.number, e.dr || '', e.cr || '', money(e.balance)]), ['', 'Closing balance', '', '', data.debit, data.credit, money(data.closing)]]);
  return <>
    <div className="path">Reports › Books › <b>Ledger</b></div>
    <div className="ph"><div><h1>{data ? data.ledger.name : 'Ledger'}</h1><p>{data ? `${data.ledger.group} · ${ddmmyyyy(data.from)} to ${ddmmyyyy(data.to)}` : 'Choose a ledger'}</p></div>
      <PeriodBar p={p} setP={setP} onCsv={data ? exp : undefined}>
        <label className="rp-d"><span>Ledger</span><input className="in" list="nm-lr" style={{ width: 240 }} value={shown} onChange={e => pick(e.target.value)} onFocus={e => e.target.select()} autoFocus={!id} /></label>
      </PeriodBar></div>
    <datalist id="nm-lr">{ledgers?.map(l => <option key={l.id} value={l.name}>{l.group_name}</option>)}</datalist>
    {err && <p className="msg bad">{err}</p>}
    {data && <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Particulars</th><th>Type</th><th>Voucher No.</th><th className="num">Debit ₹</th><th className="num">Credit ₹</th><th className="num">Balance ₹</th>{data.fx && <><th className="num">{data.fx.currency} Amount</th><th className="num">Rate</th><th className="num">{data.fx.currency} Balance</th></>}</tr></thead>
      <tbody><tr className="grp"><td>{ddmmyyyy(data.from)}</td><td>Opening balance</td><td></td><td></td><td></td><td></td><td className="num">{money(data.opening) || '0.00'}</td>{data.fx && <><td></td><td></td><td className="num">{money(data.fx.opening) || '0.00'}</td></>}</tr>
        {data.entries.map((e: any, i: number) => <tr key={i} className="click" onClick={() => openVoucher(e.voucher_id, e.base_type, go)}>
          <td>{ddmmyyyy(e.date)}</td><td>{e.particulars}{e.narration && <small>{e.narration}</small>}</td><td>{e.type}</td><td className="code">{e.number}</td>
          <td className="num">{plain(e.dr)}</td><td className="num">{plain(e.cr)}</td><td className="num">{money(e.balance)}</td>{data.fx && <><td className="num">{e.fx ? money(e.fx) : ''}</td><td className="num">{e.fx_rate || ''}</td><td className="num">{money(e.fx_balance) || '0.00'}</td></>}</tr>)}
        {!data.entries.length && <tr><td colSpan={7} className="empty">No entries in this period.</td></tr>}</tbody>
      <tfoot><tr className="tot"><td></td><td>Total of the period</td><td></td><td></td><td className="num">{plain(data.debit)}</td><td className="num">{plain(data.credit)}</td><td></td>{data.fx && <><td></td><td></td><td></td></>}</tr>
        <tr className="big"><td>{ddmmyyyy(data.to)}</td><td>Closing balance</td><td></td><td></td><td></td><td></td><td className="num">{money(data.closing) || '0.00'}</td>{data.fx && <><td></td><td></td><td className="num">{money(data.fx.closing) || '0.00'}</td></>}</tr></tfoot></table></div></div>}
  </>;
}
