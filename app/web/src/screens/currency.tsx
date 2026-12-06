// FX01 Currencies and Rates: daily rates, foreign-currency position and the exchange difference journal (AS 11).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { inr, plain, money, csv } from '../lib/report';
import { openLedger } from './ledgerreport';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
export function Currencies({ toast, go }: Ctx) {
  const { data: curs } = useLoad<any[]>('/api/currencies');
  const { data: rates, reload: reRates } = useLoad<any[]>('/api/fx/rates');
  const [to, setTo] = useState(today());
  const { data: pos, reload: rePos } = useLoad<any>('/api/fx/position?to=' + to);
  const [f, setF] = useState({ currency: 'USD', on_date: today(), rate: '' });
  const [err, setErr] = useState('');
  const add = () => send('PUT', '/api/fx/rates', f).then(r => { setErr(''); toast(`${r.currency} ${r.rate} saved for ${ddmmyyyy(r.on_date)}`); setF({ ...f, rate: '' }); reRates(); rePos(); }).catch(e => setErr(e.message));
  const del = (r: any) => send('DELETE', `/api/fx/rates/${r.currency}/${r.on_date}`).then(() => { reRates(); rePos(); });
  const post = () => send('POST', '/api/fx/revalue', { date: to }).then(r => { setErr(''); toast(`${r.number} posted · exchange ${r.gain >= 0 ? 'gain' : 'loss'} ${plain(r.gain)}`); rePos(); }).catch(e => setErr(e.message));
  return <>
    <div className="path">Accounting › Currency › <b>Currencies and Rates</b></div>
    <div className="ph"><div><h1>Currencies and Rates</h1><p>Rates are rupees for one unit. A voucher takes the latest rate on or before its date; you can change it on the line.</p></div>
      <div className="tools rp-bar"><label className="rp-d"><span>Position as on</span><input className="in" type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
        {pos && <button className="btn" onClick={() => csv('Foreign currency position ' + to, [['Ledger', 'Currency', 'Balance in currency', 'Rate', 'Value ₹', 'Books ₹', 'Difference ₹'], ...pos.rows.map((r: any) => [r.name, r.currency, r.fx, r.rate ?? '', r.value ?? '', r.inr, r.diff ?? ''])])}>Excel (CSV)</button>}
        <button className="btn p" onClick={post} disabled={!pos?.rows.some((r: any) => Math.abs(r.diff || 0) >= 0.01)}>Post Exchange Difference</button></div></div>
    {err && <p className="msg bad" role="alert">{err}</p>}
    <div className="cd"><h2>Foreign-currency balances</h2><div className="tw"><table className="rp"><thead><tr><th>Ledger</th><th>Currency</th><th className="num">Balance in currency</th><th className="num">Rate on {ddmmyyyy(to)}</th><th className="num">Value at rate ₹</th><th className="num">In books ₹</th><th className="num">Gain / (loss) ₹</th></tr></thead><tbody>
      {pos?.rows.map((r: any) => <tr key={r.id} className="click" onClick={() => openLedger(r.id, go)}><td>{r.name}<small>{r.group_name}</small></td><td className="code">{r.currency}</td>
        <td className="num">{money(r.fx) || '0.00'}</td><td className="num">{r.rate ?? <span className="pill bad">No rate</span>}</td><td className="num">{r.value == null ? '' : money(r.value) || '0.00'}</td>
        <td className="num">{money(r.inr) || '0.00'}</td><td className="num">{r.diff == null ? '' : inr(r.diff)}</td></tr>)}
      {pos && !pos.rows.length && <tr><td colSpan={7} className="empty">No foreign-currency ledgers. Set a currency on an export customer, import supplier or foreign bank account in Ledgers.</td></tr>}</tbody>
      {pos?.rows.length > 0 && <tfoot><tr className="tot"><td colSpan={6}>Exchange difference to post</td><td className="num">{inr(pos.total)}</td></tr></tfoot>}</table></div>
      <p className="muted pad">Posting restates each balance at the rate of the date: a settled bill leaves its realised gain or loss, an open balance its unrealised one. The journal goes to Exchange Gain or Loss.</p></div>
    <div className="cd"><h2>Rates</h2>
      <div className="tools rp-bar pad">
        <label className="rp-d"><span>Currency</span><select className="in" value={f.currency} onChange={e => setF({ ...f, currency: e.target.value })}>{curs?.filter(c => c.code !== 'INR').map(c => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</select></label>
        <label className="rp-d"><span>Date</span><input className="in" type="date" value={f.on_date} onChange={e => setF({ ...f, on_date: e.target.value })} /></label>
        <label className="rp-d"><span>Rate ₹</span><input className="in num" inputMode="decimal" value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} onKeyDown={e => e.key === 'Enter' && add()} /></label>
        <button className="btn" onClick={add} disabled={!f.rate}>Save Rate</button></div>
      <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Currency</th><th className="num">Rate ₹</th><th></th></tr></thead><tbody>
        {rates?.map(r => <tr key={r.currency + r.on_date}><td>{ddmmyyyy(r.on_date)}</td><td className="code">{r.currency}</td><td className="num">{r.rate}</td><td><button className="btn t" onClick={() => del(r)}>Remove</button></td></tr>)}
        {rates && !rates.length && <tr><td colSpan={4} className="empty">No rates yet.</td></tr>}</tbody></table></div></div>
  </>;
}
