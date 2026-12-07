// EW01 e-Way Bill (practice mode): invoices and delivery challans that need an e-way bill, Part A and B built and checked
// like the portal, vehicle updates, validity extension near expiry and cancellation within 24 hours.
import { useEffect, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, csv, plain } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const CLS: Record<string, string> = { Active: 'ok', Pending: 'warn', 'Part B pending': 'warn', Expired: 'bad', Cancelled: 'bad', 'Not required': 'info', 'Document cancelled': 'info' };
const MODES = [['1', 'Road'], ['2', 'Rail'], ['3', 'Air'], ['4', 'Ship']];
const SUB = [['1', 'Supply'], ['3', 'Export'], ['4', 'Job work'], ['5', 'For own use'], ['8', 'Others'], ['10', 'Line sales'], ['12', 'Exhibition or fairs']];
const UPD = [['1', 'Due to break down'], ['2', 'Due to transhipment'], ['3', 'Others']];
const EXT = [['1', 'Natural calamity'], ['2', 'Law and order'], ['4', 'Transhipment'], ['5', 'Accident'], ['99', 'Others']];
const CAN = [['1', 'Duplicate'], ['2', 'Order cancelled'], ['3', 'Data entry mistake'], ['4', 'Others']];
const when = (s: string) => new Date(s).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function Ewaybill({ toast }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [only, setOnly] = useState('Pending');
  const { data: r, err, reload } = useLoad<any>(ready ? `/api/ewaybill?${qs}` : null);
  const [sel, setSel] = useState<any>(null); const [t, setT] = useState<any>(null); const [chk, setChk] = useState<any>(null); const [op, setOp] = useState<any>(null);
  const rows = (r?.rows || []).filter((x: any) => !only || x.state === only || (only === 'open' && ['Active', 'Part B pending', 'Expired'].includes(x.state)));
  const src = (x: any) => x.src === 'voucher' ? { voucher_id: x.id } : { doc_id: x.id };
  const check = async (tt = t) => { if (!sel) return; try { setChk(await send('POST', '/api/ewaybill/check', { ...src(sel), ...tt })); } catch (e: any) { toast(e.message); } };
  useEffect(() => { if (sel) { const tt = { distance_km: '', trans_mode: '1', vehicle_no: '', transporter_id: '', transporter_name: '', trans_doc_no: '', sub_type: '', odc: false }; setT(tt); setOp(null); check(tt); } }, [sel?.id]);
  const act = async (f: () => Promise<any>, msg: string) => { try { await f(); toast(msg); setOp(null); reload(); check(); } catch (e: any) { toast(e.message); } };
  const cur = chk?.history?.find((h: any) => h.status === 'active');
  const set = (k: string) => (e: any) => setT({ ...t, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const exp = () => r && csv(`e-Way bills ${r.from} to ${r.to}`, [['Document', 'Date', 'Party', 'Value', 'Status', 'EWB No.', 'Valid until', 'Vehicle'], ...r.rows.map((x: any) => [x.number, x.date, x.party, x.total, x.state, x.ewb?.ewb_no, x.ewb?.valid_ist, x.ewb?.vehicle_no])]);
  return <>
    <div className="path">GST › Documents › <b>e-Way Bill</b></div>
    <div className="ph"><div><h1>e-Way Bill <span className="pill warn">Practice mode</span></h1><p>Goods moving with a value above ₹{plain(r?.limit ?? 50000)} need an e-way bill: Part A from the invoice or challan, Part B with the vehicle. Validity is a day per 200 km (20 km for over-dimensional cargo) to midnight. Live e-way bills need a GST Suvidha Provider, which is not connected yet.</p></div>
      <PeriodBar p={p} setP={setP} onCsv={exp} /></div>
    {err && <div className="cd empty">{err}</div>}
    {r && <div className="cd-stack">
      <div className="cd"><div className="tabs">{[['Pending', `To generate (${r.counts.pending})`], ['open', `Open (${r.counts.active + r.counts.partb + r.counts.expired})`], ['', `All (${r.counts.all})`]].map(([k, n], ti) =>
        <button data-sn={'T' + (ti + 1)} key={k} className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>{n}</button>)}</div>
        <div className="tw"><table className="rp"><thead><tr><th>Document</th><th>Party</th><th className="num">Value ₹</th><th>Status</th><th>EWB No.</th><th>Valid Until</th></tr></thead>
          <tbody>{rows.map((x: any) => <tr key={x.id} className="click" onClick={() => setSel(x)}><td className="code">{x.number}<small>{x.src === 'voucher' ? 'Invoice' : 'Delivery challan'} · {ddmmyyyy(x.date)}</small></td>
            <td>{x.party}</td><td className="num">{plain(x.total)}</td><td><span className={'pill ' + CLS[x.state]}>{x.state}</span></td><td className="code">{x.ewb?.ewb_no}</td><td>{x.ewb?.valid_ist}{x.ewb?.vehicle_no && <small className="code">{x.ewb.vehicle_no}</small>}</td></tr>)}
            {!rows.length && <tr><td colSpan={6} className="empty">Nothing here for this period.</td></tr>}</tbody></table></div></div>
      {sel && chk && <div className="cd"><h2 data-sn="1">{sel.number} · {sel.party}{cur && <span className="pill ok">EWB {cur.ewb_no}</span>}</h2>
        {!cur && t && <>
          <div className="frm">
            <label className="fl"><span>Reason for transport</span><select value={t.sub_type || chk.json.subSupplyType} onChange={set('sub_type')}>{SUB.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <label className="fl"><span>Distance (km)</span><input inputMode="numeric" value={t.distance_km} onChange={set('distance_km')} /></label>
            <label className="fl"><span>Mode</span><select value={t.trans_mode} onChange={set('trans_mode')}>{MODES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <label className="fl"><span>Vehicle number (Part B)</span><input value={t.vehicle_no} onChange={set('vehicle_no')} placeholder="MH12AB1234" /></label>
            <label className="fl"><span>Transporter ID</span><input value={t.transporter_id} onChange={set('transporter_id')} maxLength={15} /></label>
            <label className="fl"><span>Transporter name</span><input value={t.transporter_name} onChange={set('transporter_name')} /></label>
            <label className="fl"><span>Transport doc. no. (LR, RR, AWB)</span><input value={t.trans_doc_no} onChange={set('trans_doc_no')} maxLength={15} /></label>
            <label className="chkl fl"><input type="checkbox" checked={t.odc} onChange={set('odc')} />Over-dimensional cargo</label></div>
          {chk.errors.length > 0 && <div className="note"><b>The portal would refuse this:</b><ul>{chk.errors.map((e: string) => <li key={e}>{e}</li>)}</ul></div>}
          <div className="foot"><button className="btn" onClick={() => check()}>Check</button><span className="r">Value ₹{plain(chk.total)}{chk.required ? '' : ' · below the limit: optional'}</span>
            <button className="btn p" onClick={() => act(() => send('POST', '/api/ewaybill', { ...src(sel), ...t }), 'Practice e-way bill generated')}>Generate (Practice)</button></div></>}
        {cur && <>
          <p className="note">EWB No. <b className="code">{cur.ewb_no}</b> · generated {when(cur.generated_at)} · {cur.distance_km} km · {cur.valid_until ? <>valid until <b>{cur.valid_ist}</b></> : <span className="pill warn">Part B pending: validity starts with the vehicle</span>}{cur.vehicle_no && <> · vehicle <span className="code">{cur.vehicle_no}</span></>}</p>
          {cur.history.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>When</th><th>Change</th><th>Vehicle / Distance</th><th>Place</th><th>Reason</th></tr></thead>
            <tbody>{cur.history.map((h: any, i: number) => <tr key={i}><td>{when(h.at)}</td><td>{h.what}</td><td className="code">{h.vehicle_no || (h.remaining_km ? h.remaining_km + ' km to go' : '')}</td><td>{h.place}</td><td>{h.reason}{h.remark && <small>{h.remark}</small>}</td></tr>)}</tbody></table></div>}
          {op && <div className="frm">
            {op.kind === 'vehicle' && <><label className="fl"><span>Vehicle number</span><input value={op.vehicle_no} onChange={e => setOp({ ...op, vehicle_no: e.target.value })} /></label>
              {cur.valid_until && <label className="fl"><span>Reason</span><select value={op.reason} onChange={e => setOp({ ...op, reason: e.target.value })}>{UPD.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}</>}
            {op.kind === 'extend' && <><label className="fl"><span>Distance still to go (km)</span><input inputMode="numeric" value={op.remaining_km} onChange={e => setOp({ ...op, remaining_km: e.target.value })} /></label>
              <label className="fl"><span>Reason</span><select value={op.reason} onChange={e => setOp({ ...op, reason: e.target.value })}>{EXT.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></>}
            {op.kind === 'cancel' && <label className="fl"><span>Reason</span><select value={op.reason} onChange={e => setOp({ ...op, reason: e.target.value })}>{CAN.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>}
            {op.kind !== 'cancel' && <label className="fl"><span>{op.kind === 'extend' ? 'Current place' : 'Moving from'}</span><input value={op.place} onChange={e => setOp({ ...op, place: e.target.value })} /></label>}
            <label className="fl"><span>Remark</span><input value={op.remark} maxLength={100} onChange={e => setOp({ ...op, remark: e.target.value })} /></label>
            <div className="fbar"><button className="btn p" onClick={() => act(() => send('POST', `/api/ewaybill/${cur.id}/${op.kind}`, op), op.kind === 'vehicle' ? 'Vehicle updated' : op.kind === 'extend' ? 'Validity extended' : 'E-way bill cancelled')}>{op.kind === 'vehicle' ? 'Update Part B' : op.kind === 'extend' ? 'Extend Validity' : 'Cancel e-Way Bill'}</button><button className="btn" onClick={() => setOp(null)}>Back</button></div></div>}
          {!op && <div className="foot"><button className="btn" onClick={() => setOp({ kind: 'vehicle', vehicle_no: '', reason: '1', place: '', remark: '' })}>{cur.valid_until ? 'Change Vehicle' : 'Add Vehicle (Part B)'}</button>
            <button className="btn" onClick={() => setOp({ kind: 'extend', remaining_km: '', reason: '5', place: '', remark: '' })}>Extend Validity</button>
            <span className="r">Extension opens 8 hours before expiry and closes 8 hours after; cancel within 24 hours of generation.</span>
            <button className="btn" onClick={() => setOp({ kind: 'cancel', reason: '2', remark: '' })}>Cancel</button></div>}
        </>}
      </div>}
    </div>}
  </>;
}
