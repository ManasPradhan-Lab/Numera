// EI01 e-Invoice (practice mode): which invoices and credit notes need an IRN, the IRP request built from each with the IRP's
// checks, IRN issue in practice mode, cancellation within 24 hours, and the 30-day reporting alert.
import { useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, csv, plain } from '../lib/report';
import { openInvoicePrint } from './invoice';
import type { Ctx } from '../shell/Shell';

const CLS: Record<string, string> = { Generated: 'ok', Pending: 'warn', 'IRN cancelled': 'bad', 'Invoice cancelled': 'info', 'Not required': 'info' };
const REASONS = [['1', 'Duplicate'], ['2', 'Data entry mistake'], ['3', 'Order cancelled'], ['4', 'Others']];
const saveJson = (name: string, o: any) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

export function Einvoice({ toast, go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [only, setOnly] = useState('Pending');
  const { data: r, err, reload } = useLoad<any>(ready ? `/api/einvoice?${qs}` : null);
  const [sel, setSel] = useState<string | null>(null);
  const { data: d, reload: reDoc } = useLoad<any>(sel ? `/api/einvoice/${sel}` : null);
  const [cx, setCx] = useState<any>(null); const [pick, setPick] = useState<string[]>([]);
  const bulk = async () => { try { const x = await send('POST', '/api/einvoice/bulk', { ids: pick }); toast(`${x.done} IRN${x.done === 1 ? '' : 's'} issued (practice)` + (x.failed ? `; ${x.failed} refused: ` + x.results.filter((y: any) => !y.ok).map((y: any) => y.error).join(' · ') : '')); setPick([]); reload(); } catch (e: any) { toast(e.message); } };
  const rows = (r?.rows || []).filter((x: any) => !only || x.state === only || (only === 'alert' && x.alert));
  const act = async (f: () => Promise<any>, msg: string) => { try { await f(); toast(msg); setCx(null); reload(); reDoc(); } catch (e: any) { toast(e.message); } };
  const exp = () => r && csv(`e-Invoices ${r.from} to ${r.to}`, [['Document', 'Date', 'Buyer', 'GSTIN', 'Value', 'Status', 'IRN', 'Ack No.', 'Days'], ...r.rows.map((x: any) => [x.number, x.date, x.party, x.gstin, x.total, x.state, x.irn, x.ack_no, x.days])]);
  return <>
    <div className="path">GST › Documents › <b>e-Invoice</b></div>
    <div className="ph"><div><h1>e-Invoice <span className="pill warn">Practice mode</span></h1><p>Invoices and credit notes to registered buyers, SEZ units and exports need an IRN from the Invoice Registration Portal. Numera builds and checks the request and, in practice mode, issues the IRN the way the IRP does, marked PRACTICE. Live IRNs need a GST Suvidha Provider, which is not connected yet.</p></div>
      <PeriodBar p={p} setP={setP} onCsv={exp} /></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      {r.registrations.every((g: any) => !g.einvoice_on) && <div className="cd empty">e-Invoicing is not switched on for any GSTIN. Switch it on for a GSTIN on GS01 (needed from ₹5 crore turnover). <button className="lnk" onClick={() => go('GS01')}>Go to GS01</button></div>}
      {r.limit30 && r.counts.late + r.counts.soon > 0 && <div className="cd empty"><span className="pill bad">30-day rule</span> {r.counts.late} pending document{r.counts.late === 1 ? ' is' : 's are'} past 30 days and {r.counts.soon} will be within 5 days: the IRP does not accept invoices more than 30 days old for turnover of ₹10 crore or more.</div>}
      <div className="cd"><div className="tabs">{[['Pending', `Pending (${r.counts.pending})`], ['alert', `30-day alert (${r.counts.late + r.counts.soon})`], ['Generated', `Generated (${r.counts.generated})`], ['', `All (${r.counts.all})`]].map(([k, n], ti) =>
        <button data-sn={'T' + (ti + 1)} key={k} className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>{n}</button>)}</div>
        <div className="tw"><table className="rp"><thead><tr><th></th><th>Document</th><th>Buyer</th><th className="num">Value ₹</th><th>Status</th><th>IRN</th><th className="num">Days</th></tr></thead>
          <tbody>{rows.map((x: any) => <tr key={x.id} className="click" onClick={() => setSel(x.id)}><td onClick={e => e.stopPropagation()}>{x.state === 'Pending' && <input type="checkbox" checked={pick.includes(x.id)} onChange={e => setPick(e.target.checked ? [...pick, x.id] : pick.filter(y => y !== x.id))} />}</td><td className="code">{x.number}<small>{x.kind === 'credit_note' ? 'Credit note' : 'Invoice'} · {ddmmyyyy(x.date)}</small></td>
            <td>{x.party}<small className="code">{x.gstin || 'Export'}</small></td><td className="num">{plain(x.total)}</td><td><span className={'pill ' + CLS[x.state]}>{x.state}</span></td>
            <td className="code">{x.irn ? x.irn.slice(0, 16) + '…' : ''}{x.ack_no && <small>Ack {x.ack_no}</small>}</td>
            <td className="num">{x.days}{x.alert && <> <span className={'pill ' + (x.alert === 'late' ? 'bad' : 'warn')}>{x.alert === 'late' ? 'Over 30' : 'Soon'}</span></>}</td></tr>)}
            {!rows.length && <tr><td colSpan={7} className="empty">Nothing here for this period.</td></tr>}</tbody></table></div>
        {rows.some((x: any) => x.state === 'Pending') && <div className="foot"><button className="btn" onClick={() => setPick(rows.filter((x: any) => x.state === 'Pending').map((x: any) => x.id))}>Select All Pending</button><span className="r">{pick.length} selected</span><button className="btn p" disabled={!pick.length} onClick={bulk}>Generate Selected (Practice)</button></div>}</div>
      {d && <div className="cd"><h2 data-sn="1">{d.number} · {ddmmyyyy(d.date)}{d.active && <span className="pill ok">IRN active</span>}<button className="btn" onClick={() => openInvoicePrint(d.id, go)}>Open Invoice</button></h2>
        {d.errors.length > 0 && <div className="note"><b>The IRP would refuse this document:</b><ul>{d.errors.map((e: string) => <li key={e}>{e}</li>)}</ul></div>}
        {d.active ? <p className="note">IRN <span className="code">{d.active.irn}</span><br />Ack No. {d.active.ack_no} · {d.active.ack_dt} · {d.active.mode === 'practice' ? 'Practice (not a valid e-invoice)' : 'Live'}</p>
          : <p className="note">IRN on generation: <span className="code">{d.irn}</span> (SHA-256 of GSTIN, financial year, document type and number).</p>}
        {d.history.filter((h: any) => h.status === 'cancelled').map((h: any) => <p key={h.ack_no} className="note">Cancelled IRN {h.irn.slice(0, 16)}… on {h.cancelled_at}: {REASONS.find(([k]) => k === h.cancel_reason)?.[1]} · {h.cancel_remark}</p>)}
        {cx && <div className="frm"><label className="fl"><span>Reason</span><select value={cx.reason} onChange={e => setCx({ ...cx, reason: e.target.value })}>{REASONS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="fl"><span>Remark</span><input value={cx.remark} maxLength={100} onChange={e => setCx({ ...cx, remark: e.target.value })} /></label>
          <div className="fbar"><button className="btn p" onClick={() => act(() => send('POST', `/api/einvoice/${d.id}/cancel`, cx), 'IRN cancelled')}>Cancel IRN</button><button className="btn" onClick={() => setCx(null)}>Back</button></div></div>}
        {!cx && <div className="foot"><button className="btn" onClick={() => saveJson(`EINV_${d.number.replace(/\//g, '-')}.json`, d.json)}>Request JSON</button>
          <span className="r">{d.active ? 'Cancel within 24 hours of the acknowledgement; after that issue a credit note.' : d.applies ? '' : 'e-Invoicing is off for this GSTIN (GS01).'}</span>
          {d.active ? <button className="btn" onClick={() => setCx({ reason: '2', remark: '' })}>Cancel IRN</button>
            : <button className="btn p" disabled={d.errors.length > 0 || !d.applies || d.history.length > 0} onClick={() => act(() => send('POST', `/api/einvoice/${d.id}/generate`, {}), 'Practice IRN issued')}>Generate IRN (Practice)</button>}</div>}
      </div>}
    </div>}
  </>;
}
