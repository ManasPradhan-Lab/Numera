// LC01 Landed Cost: freight, duty, clearing and loading booked on their own voucher, added to the stock value of goods on purchase bills.
import { useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const today = () => new Date().toLocaleDateString('en-CA');
const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = (n: number) => Math.round(n * 100) / 100;

export function LandedCost({ toast }: Ctx) {
  const { data: sources, reload: reSrc } = useLoad<any[]>('/api/landed-costs/sources');
  const { data: list, reload } = useLoad<any[]>('/api/landed-costs');
  const [h, setH] = useState({ date: today(), src: '', description: '', amount: '', basis: 'value', from: '', to: today() });
  const { data: bl, reload: reBills } = useLoad<any>(`/api/landed-costs/bills?to=${h.to}${h.from ? '&from=' + h.from : ''}`);
  const [picked, setPicked] = useState<string[]>([]); const [manual, setManual] = useState<Record<string, string>>({});
  const [err, setErr] = useState(''); const [cancelling, setCancelling] = useState<any>(null); const [reason, setReason] = useState('');
  const src = sources?.find(s => s.id === h.src);
  const amount = Number(h.amount) || 0;
  const lines = useMemo(() => (bl?.bills || []).filter((b: any) => picked.includes(b.id)).flatMap((b: any) => b.lines.map((l: any) => ({ ...l, bill: b.number, voucher_id: b.id }))), [bl, picked]);
  const split = useMemo(() => { if (h.basis === 'manual') return lines.map((l: any) => Number(manual[l.voucher_id + ':' + l.line_no]) || 0);
    const w = lines.map((l: any) => h.basis === 'qty' ? l.base_qty : l.taxable); const tw = w.reduce((a: number, x: number) => a + x, 0) || 1; let left = amount;
    return lines.map((_: any, k: number) => { const a = k === lines.length - 1 ? r2(left) : r2(amount * w[k] / tw); left = r2(left - a); return a; }); }, [lines, h.basis, amount, manual]);
  const chooseSrc = (id: string) => { const s = sources?.find(x => x.id === id); setH({ ...h, src: id, amount: s ? String(r2(s.cost - s.used)) : h.amount, description: s ? (s.narration || s.number) : h.description }); };
  const save = async () => { try {
    const r = await send('POST', '/api/landed-costs', { date: h.date, source_voucher_id: h.src || null, description: h.description, amount, basis: h.basis, bill_ids: picked,
      manual: h.basis === 'manual' ? lines.map((l: any, k: number) => ({ voucher_id: l.voucher_id, line_no: l.line_no, amount: split[k] })) : undefined });
    toast(`${r.number} saved`); setPicked([]); setManual({}); setH({ ...h, src: '', amount: '', description: '' }); setErr(''); reload(); reSrc(); reBills(); } catch (e: any) { setErr(e.message); } };
  const cancel = async () => { try { await send('POST', `/api/landed-costs/${cancelling.id}/cancel`, { reason }); toast(`${cancelling.number} cancelled`); setCancelling(null); setReason(''); reload(); reSrc(); reBills(); } catch (e: any) { toast(e.message); } };
  const total = r2(split.reduce((a: number, x: number) => a + x, 0));
  const ready = amount > 0 && picked.length > 0 && Math.abs(total - amount) < 0.005 && (!src || amount <= r2(src.cost - src.used) + 0.004);
  return <div>
    <div className="path">Purchase › Documents › <b>Landed Cost</b></div>
    <div className="ph"><div><h1>Landed Cost</h1><p>Add freight, duty, clearing or loading to the cost of goods bought. Book the cost first (transporter's bill, payment or journal to an expense ledger); this adds it to the stock value of the bills chosen. No accounting entry.</p></div></div>
    <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">Cost</h2><div className="fg">
          <label className="fld"><span>Date <i>*</i></span><DateInput className="in" value={h.date} onChange={e => setH({ ...h, date: e.target.value })} /></label>
          <label className="fld"><span>Booked On</span><select className="in" value={h.src} onChange={e => chooseSrc(e.target.value)}><option value="">Not linked</option>
            {sources?.map(s => <option key={s.id} value={s.id}>{s.number} · {ddmmyyyy(s.date)}{s.party ? ' · ' + s.party : ''} · ₹{f2(s.cost - s.used)} left</option>)}</select></label>
          <label className="fld"><span>Amount ₹ <i>*</i></span><input className="in num" inputMode="decimal" value={h.amount} onChange={e => setH({ ...h, amount: e.target.value })} /></label>
          <label className="fld"><span>Split By</span><select className="in" value={h.basis} onChange={e => setH({ ...h, basis: e.target.value })}><option value="value">Value of goods</option><option value="qty">Quantity</option><option value="manual">Amounts I type</option></select></label>
          <label className="fld fl w"><span>Description</span><input className="in" maxLength={200} placeholder="Freight, LR number…" value={h.description} onChange={e => setH({ ...h, description: e.target.value })} /></label>
        </div></div>
        <div className="cd"><h2 data-sn="2">Purchase Bills</h2>
          <div className="fg"><label className="fld"><span>Bills From</span><DateInput className="in" value={h.from || bl?.from || ''} onChange={e => setH({ ...h, from: e.target.value })} /></label>
            <label className="fld"><span>To</span><DateInput className="in" value={h.to} onChange={e => setH({ ...h, to: e.target.value })} /></label></div>
          <div className="tw"><table className="rp"><thead><tr><th></th><th>Bill</th><th>Date</th><th>Supplier</th><th className="num">Goods ₹</th><th className="num">Landed So Far ₹</th></tr></thead>
            <tbody>{bl?.bills.map((b: any) => <tr key={b.id} className={picked.includes(b.id) ? 'on' : ''}><td><input type="checkbox" aria-label={`Choose ${b.number}`} checked={picked.includes(b.id)} onChange={e => setPicked(e.target.checked ? [...picked, b.id] : picked.filter(x => x !== b.id))} /></td>
              <td className="code">{b.number}<small>{b.ref_no}</small></td><td>{ddmmyyyy(b.date)}</td><td>{b.party}</td><td className="num">{f2(b.taxable)}</td><td className="num">{b.landed ? f2(b.landed) : ''}</td></tr>)}
              {bl && !bl.bills.length && <tr><td colSpan={6} className="empty">No purchase bills with stock items in these dates.</td></tr>}</tbody></table></div></div>
        {lines.length > 0 && <div className="cd"><h2 data-sn="3">Split</h2>
          <div className="tw"><table className="rp"><thead><tr><th>Bill</th><th>Item</th><th className="num">Qty</th><th className="num">Goods ₹</th><th className="num">Cost Added ₹</th><th className="num">New Rate ₹</th></tr></thead>
            <tbody>{lines.map((l: any, k: number) => <tr key={l.voucher_id + l.line_no}><td className="code">{l.bill}</td><td>{l.item}</td><td className="num">{l.qty} {l.uqc}</td><td className="num">{f2(l.taxable)}</td>
              <td className="num">{h.basis === 'manual' ? <input className="in num" inputMode="decimal" style={{ width: 100 }} value={manual[l.voucher_id + ':' + l.line_no] || ''} onChange={e => setManual({ ...manual, [l.voucher_id + ':' + l.line_no]: e.target.value })} aria-label={`Cost for ${l.item}`} /> : f2(split[k])}</td>
              <td className="num">{f2((l.taxable + split[k]) / l.qty)}</td></tr>)}</tbody></table></div>
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="r">Split ₹{f2(total)} of ₹{f2(amount)}</span><button className="btn p" onClick={save} disabled={!ready}>Save Landed Cost</button></div></div>}
      </div>
      <div className="col view">
        <div className="cd"><h2 data-sn="4">Landed Cost Entries</h2><ul className="ls">{list?.length ? list.slice(0, 15).map(x =>
          <li key={x.id}><button onClick={() => x.status === 'posted' && setCancelling(x)} title={x.status === 'posted' ? 'Click to cancel' : x.cancel_reason}><span className="code">{x.number}</span>
            <span>{x.description}<small>{ddmmyyyy(x.date)} · ₹{f2(x.amount)} on {[...new Set(x.lines.map((l: any) => l.bill))].join(', ')}{x.source ? ' · from ' + x.source : ''}{x.status === 'cancelled' ? ' · Cancelled' : ''}</small></span></button></li>)
          : <li className="note">None saved yet.</li>}</ul></div>
        {cancelling && <div className="cd"><h2 data-sn="5">Cancel {cancelling.number}</h2><div className="fg one"><label className="fld"><span>Reason <i>*</i></span><input className="in" autoFocus value={reason} onChange={e => setReason(e.target.value)} /></label></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCancelling(null)}>Keep It</button><button className="btn p" disabled={!reason.trim()} onClick={cancel}>Cancel Entry</button></div></div>}
      </div>
    </div>
  </div>;
}
