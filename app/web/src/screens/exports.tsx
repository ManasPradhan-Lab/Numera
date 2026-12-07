// EXP1 Export Data (PLT-18): masters and vouchers to Excel, CSV, JSON or Tally XML. Reports have their own Export menu.
import { useState } from 'react';
import type { Ctx } from '../shell/Shell';
import { DateInput } from '../lib/ui';

const WHAT = [
  { k: 'ledgers', label: 'Ledgers', hint: 'With group, GSTIN, PAN, opening balance, credit terms and contact details.' },
  { k: 'items', label: 'Items', hint: 'With HSN/SAC, unit, GST rate, prices, group and opening stock.' },
  { k: 'groups', label: 'Account Groups', hint: 'Numera\'s groups and your own, with the group each falls under.' },
  { k: 'masters', label: 'All Masters (Tally)', hint: 'Groups, ledgers, units, stock groups and stock items in one Tally XML file.' },
  { k: 'vouchers', label: 'Vouchers', hint: 'Posted vouchers in the period, line by line. Tally XML carries the accounting entries; item details stay in Numera.' },
] as const;
const FMT = [{ k: 'xlsx', label: 'Excel' }, { k: 'csv', label: 'CSV' }, { k: 'json', label: 'JSON' }, { k: 'xml', label: 'Tally XML' }] as const;

export function ExportData({ company }: Ctx) {
  const fy = company?.fy?.match(/(\d{4})/)?.[1];
  const [what, setWhat] = useState<string>('ledgers'); const [fmt, setFmt] = useState<string>('xlsx');
  const [from, setFrom] = useState(fy ? `${fy}-04-01` : ''); const [to, setTo] = useState(new Date().toLocaleDateString('en-CA'));
  const W = WHAT.find(x => x.k === what)!; const f = what === 'masters' ? 'xml' : fmt;
  const href = `/api/export/${what}?format=${f}${what === 'vouchers' ? `&from=${from}&to=${to}` : ''}`;
  return <>
    <div className="path">Settings › Setup › <b>Export Data</b></div>
    <div className="ph"><div><h1>Export Data</h1><p>Take masters and vouchers out of Numera: to Excel, CSV or JSON, or to Tally (Gateway of Tally › Import › Masters or Transactions). Every report also has an Export menu.</p></div>
      <div className="tools"><a className="btn p" href={href}>Download</a></div></div>
    <div className="cd"><h2 data-sn="1">What to Export</h2><div className="imp-f">
      <div className="seg">{WHAT.map(x => <button key={x.k} className={what === x.k ? 'on' : ''} onClick={() => setWhat(x.k)}>{x.label}</button>)}</div>
      <p className="note">{W.hint}</p>
      {what === 'vouchers' && <div className="imp-row"><label className="rp-d"><span>From</span><DateInput className="in" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label className="rp-d"><span>To</span><DateInput className="in" value={to} onChange={e => setTo(e.target.value)} /></label></div>}
      <div className="imp-row"><span className="note">Format</span><div className="seg">{FMT.map(x => <button key={x.k} className={f === x.k ? 'on' : ''} disabled={what === 'masters' && x.k !== 'xml'} onClick={() => setFmt(x.k)}>{x.label}</button>)}</div></div>
      {f === 'xml' && <p className="note">In TallyPrime, open (or create) the company, then Gateway of Tally › Import › {what === 'vouchers' ? 'Transactions' : 'Masters'} and choose this file. Import masters before vouchers.</p>}
    </div></div>
  </>;
}
