// BE01 Bill of Entry (PUR-05): customs duty and IGST on imported goods. Duty is added to the stock value of the
// overseas supplier's bill; IGST is credit shown in GSTR-3B 4(A)(1) Import of goods.
import { useEffect, useState } from 'react';
import { Icon } from '../lib/icons';
import { useLoad, send, Field, ddmmyyyy, DateInput } from '../lib/ui';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toLocaleDateString('en-CA');
const line = () => ({ description: '', hsn: '', assessable: '', bcd_rate: '10', sws_exempt: false, igst_rate: '18', cess_rate: '' });
const blank = () => ({ be_no: '', be_date: today(), port_code: '', purchase_id: '', pay_ledger_id: '', lines: [line()] });

export function BillOfEntry({ toast, go }: Ctx) {
  const { data: list, reload } = useLoad<any[]>('/api/bills-of-entry');
  const { data: bills, reload: reBills } = useLoad<any[]>('/api/bills-of-entry/purchases');
  const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const banks = (ledgers || []).filter(l => l.is_active && /bank|cash/i.test(l.group_name || ''));
  const [f, setF] = useState<any>(null); const [pv, setPv] = useState<any>(null); const [err, setErr] = useState(''); const [cancel, setCancel] = useState<{ id: string; reason: string } | null>(null);
  useEffect(() => { if (!f) return; const t = setTimeout(() => send('POST', '/api/bills-of-entry/preview', { lines: f.lines }).then(r => { setPv(r); setErr(''); }).catch(e => { setPv(null); if (f.lines.some((l: any) => Number(l.assessable) > 0)) setErr(e.message); }), 300); return () => clearTimeout(t); }, [f?.lines]);
  const setL = (i: number, p: any) => setF({ ...f, lines: f.lines.map((l: any, k: number) => k === i ? { ...l, ...p } : l) });
  const save = async () => { try { const r = await send('POST', '/api/bills-of-entry', f); toast(`${r.voucher} saved: duty ₹${f2(r.bcd + r.sws)}, IGST ₹${f2(r.igst)}`); setF(null); reload(); reBills(); } catch (e: any) { setErr(e.message); } };
  const doCancel = async () => { try { await send('POST', `/api/bills-of-entry/${cancel!.id}/cancel`, { reason: cancel!.reason }); toast('Bill of entry cancelled'); setCancel(null); reload(); reBills(); } catch (e: any) { toast(e.message); } };
  return <div>
    <div className="path">Purchase › Documents › <b>Bill of Entry</b></div>
    <div className="ph"><div><h1>Bill of Entry</h1><p>Customs duty (BCD and Social Welfare Surcharge) and IGST paid on imported goods. Duty is added to the stock value of the supplier's bill; IGST is credit in GSTR-3B 4(A)(1). Enter the supplier's bill first in <button className="lnk" onClick={() => go('PI01')}>Purchase Bill</button>.</p></div>
      <div className="tools"><button className="btn p" onClick={() => { setErr(''); setPv(null); setF(blank()); }}><Icon k="plus" />New Bill of Entry</button></div></div>
    {f && <div className="cd"><h2 data-sn="1">New bill of entry</h2>{err && <p className="msg bad">{err}</p>}
      <div className="frm">
        <Field label="Bill of entry no."><input autoFocus inputMode="numeric" maxLength={8} value={f.be_no} onChange={e => setF({ ...f, be_no: e.target.value })} /></Field>
        <Field label="Date"><DateInput value={f.be_date} onChange={e => setF({ ...f, be_date: e.target.value })} /></Field>
        <Field label="Port code" hint="e.g. INNSA1 (Nhava Sheva)"><input maxLength={6} value={f.port_code} onChange={e => setF({ ...f, port_code: e.target.value.toUpperCase() })} /></Field>
        <Field label="Supplier's bill" wide><select value={f.purchase_id} onChange={e => setF({ ...f, purchase_id: e.target.value })}><option value="">None (duty only to the Customs Duty ledger)</option>
          {bills?.map(b => <option key={b.id} value={b.id}>{b.number} ({b.ref_no}) · {b.supplier} · {ddmmyyyy(b.date)} · ₹{f2(b.taxable)}</option>)}</select></Field>
        <Field label="Paid from"><select value={f.pay_ledger_id} onChange={e => setF({ ...f, pay_ledger_id: e.target.value })}><option value="">Not paid yet (Customs Duty Payable)</option>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
      </div>
      <div className="tw"><table className="rp"><thead><tr><th>Description</th><th>HSN</th><th className="num">Assessable Value ₹</th><th className="num">BCD %</th><th>SWS</th><th className="num">IGST %</th><th className="num">Cess %</th><th className="num">Duty ₹</th><th className="num">IGST ₹</th><th></th></tr></thead>
        <tbody>{f.lines.map((l: any, i: number) => { const c = pv?.lines?.[i]; return <tr key={i}>
          <td><input className="in" value={l.description} onChange={e => setL(i, { description: e.target.value })} aria-label="Description" /></td>
          <td><input className="in" inputMode="numeric" maxLength={8} value={l.hsn} onChange={e => setL(i, { hsn: e.target.value })} aria-label="HSN" /></td>
          <td><input className="in num" inputMode="decimal" value={l.assessable} onChange={e => setL(i, { assessable: e.target.value })} aria-label="Assessable value" /></td>
          <td><input className="in num" inputMode="decimal" value={l.bcd_rate} onChange={e => setL(i, { bcd_rate: e.target.value })} aria-label="BCD rate" /></td>
          <td><label className="chkl"><input type="checkbox" checked={!l.sws_exempt} onChange={e => setL(i, { sws_exempt: !e.target.checked })} />10%</label></td>
          <td><select className="in" value={l.igst_rate} onChange={e => setL(i, { igst_rate: e.target.value })} aria-label="IGST rate">{[0, 0.1, 0.25, 1, 1.5, 3, 5, 12, 18, 28, 40].map(r => <option key={r} value={r}>{r}%</option>)}</select></td>
          <td><input className="in num" inputMode="decimal" value={l.cess_rate} onChange={e => setL(i, { cess_rate: e.target.value })} aria-label="Cess rate" /></td>
          <td className="num">{c ? f2(c.bcd + c.sws) : ''}</td><td className="num">{c ? f2(c.igst + c.cess) : ''}</td>
          <td>{f.lines.length > 1 && <button className="del" onClick={() => setF({ ...f, lines: f.lines.filter((_: any, k: number) => k !== i) })} title="Remove line">✕</button>}</td></tr>; })}</tbody>
        {pv && <tfoot><tr className="tot"><td colSpan={2}>Total</td><td className="num">{f2(pv.totals.assessable)}</td><td colSpan={4} className="num">BCD {f2(pv.totals.bcd)} · SWS {f2(pv.totals.sws)}</td><td className="num">{f2(pv.totals.duty)}</td><td className="num">{f2(pv.totals.igst + pv.totals.cess)}</td><td></td></tr></tfoot>}</table></div>
      <div className="fbar"><button className="btn t" onClick={() => setF({ ...f, lines: [...f.lines, line()] })}>+ Add Line</button><span className="r"></span>{pv && <span className="pill info">Paid to customs ₹{f2(pv.totals.payable)}</span>}
        <button className="btn p" onClick={save}>Save</button><button className="btn" onClick={() => setF(null)}>Close</button></div></div>}
    <div className="cd"><div className="tw"><table className="rp"><thead><tr><th>Bill of Entry</th><th>Port</th><th>Supplier's Bill</th><th className="num">Assessable ₹</th><th className="num">BCD + SWS ₹</th><th className="num">IGST ₹</th><th>Journal</th><th></th></tr></thead>
      <tbody>{list?.length ? list.map(b => [<tr key={b.id}><td><b className="code">{b.be_no}</b><small>{ddmmyyyy(b.be_date)}{b.status === 'cancelled' && ' · Cancelled'}</small></td><td>{b.port_code}</td>
        <td>{b.purchase ? `${b.purchase} (${b.purchase_ref})` : ''}<small>{b.supplier || ''}</small></td><td className="num">{f2(b.assessable)}</td><td className="num">{f2(b.bcd + b.sws)}</td><td className="num">{f2(b.igst + b.cess)}</td><td className="code">{b.voucher}</td>
        <td className="row-act">{b.status === 'posted' && <button className="btn t" onClick={() => setCancel({ id: b.id, reason: '' })}>Cancel</button>}</td></tr>,
        cancel && cancel.id === b.id && <tr key={b.id + 'c'}><td colSpan={8}><div className="foot"><span>Reason for cancelling {b.be_no}:</span><input className="in" autoFocus value={cancel.reason} onChange={e => setCancel({ id: b.id, reason: e.target.value })} />
          <span className="r"></span><button className="btn" onClick={() => setCancel(null)}>Keep</button><button className="btn p" disabled={!cancel.reason.trim()} onClick={doCancel}>Cancel Bill of Entry</button></div></td></tr>])
        : <tr><td colSpan={8} className="empty">No bills of entry yet.</td></tr>}</tbody></table></div></div>
  </div>;
}
