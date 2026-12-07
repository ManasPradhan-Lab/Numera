// QC01 Inspections, QCP1 Inspection Plans, QCR1 Rejection Analysis (MFG-07 quality checks).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { usePeriod, PeriodBar, csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const q3 = (n: number) => (n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const today = () => new Date().toLocaleDateString('en-CA');
const TABS: Record<string, string> = { QC01: 'Inspections', QCP1: 'Inspection Plans', QCR1: 'Rejection Analysis' };
const lim = (p: any) => p.check ? 'pass / fail' : p.min != null && p.max != null ? `${p.min} to ${p.max}` : p.min != null ? `at least ${p.min}` : `at most ${p.max}`;

export function Quality({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'QC01';
  const { p, setP, qs, ready } = usePeriod();
  const { data: pend, reload: rePend } = useLoad<any[]>(t === 'QC01' ? '/api/qc/pending' : null);
  const { data: done, reload: reDone } = useLoad<any[]>(t === 'QC01' && ready ? `/api/qc/inspections?${qs}` : null);
  const { data: plans, reload: rePlans } = useLoad<any[]>(t === 'QCP1' ? '/api/qc/plans' : null);
  const { data: items } = useLoad<any[]>(t === 'QCP1' ? '/api/items' : null);
  const { data: sum } = useLoad<any>(t === 'QCR1' && ready ? `/api/qc/summary?${qs}` : null);
  const [sel, setSel] = useState<any>(null); const [f, setF] = useState<any>({}); const [err, setErr] = useState('');
  const [plan, setPlan] = useState<any>(null);

  const pick = (r: any) => { setSel(r); setErr(''); setF({ date: today(), qty_inspected: String(r.sample), qty_rejected: '', reason: '', res: {} }); };
  const save = async () => {
    try {
      const r = await send('POST', '/api/qc/inspections', { date: f.date, source_id: sel.source_id, item_id: sel.item_id, qty_inspected: f.qty_inspected, qty_rejected: f.qty_rejected || 0, reason: f.reason,
        results: sel.parameters.map((p: any) => p.check ? { name: p.name, ok: !!f.res[p.name] } : { name: p.name, value: f.res[p.name] ?? '' }) });
      toast(`${r.number}: ${r.outcome === 'accepted' ? 'accepted' : r.outcome === 'part' ? 'part rejected' : 'rejected'}${r.transfer_no ? ` (${r.transfer_no})` : ''}`); setSel(null); rePend(); reDone();
    } catch (e: any) { setErr(e.message); }
  };
  const [cx, setCx] = useState<any>(null); const [why, setWhy] = useState('');
  const cancel = async () => { try { await send('POST', `/api/qc/inspections/${cx.id}/cancel`, { reason: why }); toast(`${cx.number} cancelled`); setCx(null); setWhy(''); rePend(); reDone(); } catch (e: any) { toast(e.message); } };
  const savePlan = async () => {
    try { const r = await send('PUT', `/api/qc/plans/${plan.item_id}`, plan); toast(`Plan for ${r.item} saved`); setPlan(null); setErr(''); rePlans(); } catch (e: any) { setErr(e.message); } };
  const delPlan = async (x: any) => { try { await send('DELETE', `/api/qc/plans/${x.item_id}`); toast(`Plan for ${x.item} removed`); rePlans(); } catch (e: any) { toast(e.message); } };
  const exp = () => {
    if (t === 'QCR1' && sum) csv(`Rejections ${sum.from} to ${sum.to}`, [['By', 'Name', 'Lots', 'Received', 'Rejected', 'Rejection %', 'Failed lots', 'Accepted on deviation'],
      ...sum.suppliers.map((r: any) => ['Supplier', r.name, r.lots, r.received, r.rejected, r.rate, r.failed, r.deviations]), ...sum.items.map((r: any) => ['Item', r.name, r.lots, r.received, r.rejected, r.rate, r.failed, r.deviations])]);
    if (t === 'QC01' && done) csv(`Inspections ${p.from} to ${p.to}`, [['Number', 'Date', 'Stage', 'Source', 'Party', 'Item', 'Received', 'Inspected', 'Rejected', 'Verdict', 'Outcome', 'Reason', 'Status'],
      ...done.map((r: any) => [r.number, r.date, r.stage, r.source_no, r.party || '', r.item, r.qty_received, r.qty_inspected, r.qty_rejected, r.verdict, r.outcome, r.reason || '', r.status])]);
  };
  const goods = (items || []).filter((i: any) => !i.is_service && i.is_active !== false);

  return <div>
    <div className="path">Inventory › Quality › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'QC01' ? 'Goods received and produced that wait for inspection under their item’s plan. Record the results; rejected quantity moves to the Rejected Stock godown, ready for a purchase return, rework or scrap.'
      : t === 'QCP1' ? 'What to check for each item, the limits, the sample size, and when: on receipt from suppliers, after production, or both.'
      : 'Rejection rate by supplier and by item for lots inspected in the period, and lots accepted although a result was outside its limits.'}</p></div>
      {t !== 'QCP1' && <PeriodBar p={p} setP={setP} onCsv={exp} />}</div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>

    {t === 'QC01' && <div className="ent">
      <div className="col view">
        <div className="cd"><h2 data-sn="1">Waiting for Inspection</h2><div className="tw"><table className="rp"><thead><tr><th>Received</th><th>Item</th><th className="num">Qty</th><th className="num">Sample</th><th></th></tr></thead>
          <tbody>{pend?.length ? pend.map((r: any) => <tr key={r.source_id + r.item_id} className={sel?.source_id === r.source_id && sel?.item_id === r.item_id ? 'sel' : ''}><td><b>{r.source_no}</b><small>{ddmmyyyy(r.date)} · {r.stage === 'production' ? 'Production' : r.party || 'Receipt'}</small></td>
            <td>{r.item}</td><td className="num">{q3(r.qty)} {r.uqc}</td><td className="num">{q3(r.sample)}</td><td className="row-act"><button className="btn t" onClick={() => pick(r)}>Inspect</button></td></tr>)
            : <tr><td colSpan={5} className="empty">{pend ? 'Nothing waiting. Add an inspection plan for an item to start.' : 'Loading…'}</td></tr>}</tbody></table></div></div>
        {sel && <div className="cd"><h2 data-sn="2">Inspect {sel.item} · {sel.source_no}</h2><div className="fg">
          <label className="fld"><span>Date</span><DateInput className="in" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></label>
          <label className="fld"><span>Qty Inspected</span><input className="in num" inputMode="decimal" value={f.qty_inspected} onChange={e => setF({ ...f, qty_inspected: e.target.value })} /></label>
          {sel.parameters.map((p: any) => <label key={p.name} className="fld"><span>{p.name} <small>({lim(p)}{p.unit ? ' ' + p.unit : ''})</small></span>
            {p.check ? <select className="in" value={f.res[p.name] ? 'y' : 'n'} onChange={e => setF({ ...f, res: { ...f.res, [p.name]: e.target.value === 'y' } })}><option value="n">Fail</option><option value="y">Pass</option></select>
              : <input className="in num" inputMode="decimal" value={f.res[p.name] ?? ''} onChange={e => setF({ ...f, res: { ...f.res, [p.name]: e.target.value } })} />}</label>)}
          <label className="fld"><span>Qty Rejected</span><input className="in num" inputMode="decimal" placeholder="0" value={f.qty_rejected} onChange={e => setF({ ...f, qty_rejected: e.target.value })} /></label>
          <label className="fld"><span>Reason (rejection or deviation)</span><input className="in" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} /></label>
        </div>{err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setSel(null)}>Back</button><button className="btn p" onClick={save}>Save Inspection</button></div></div>}
      </div>
      <div className="col view"><div className="cd"><h2 data-sn="3">Inspections</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Item</th><th className="num">Rejected</th><th>Result</th><th></th></tr></thead>
        <tbody>{done?.length ? done.map((x: any) => <tr key={x.id}><td><b>{x.number}</b><small>{ddmmyyyy(x.date)} · {x.source_no}{x.party ? ' · ' + x.party : ''}</small></td><td>{x.item}</td>
          <td className="num">{x.qty_rejected ? `${q3(x.qty_rejected)} ${x.uqc}` : ''}</td>
          <td>{x.status === 'cancelled' ? <span className="pill">Cancelled</span> : <span className={'pill ' + (x.outcome === 'accepted' ? (x.verdict === 'pass' ? 'ok' : 'warn') : 'bad')}>{x.outcome === 'accepted' ? (x.verdict === 'pass' ? 'Accepted' : 'Deviation') : x.outcome === 'part' ? 'Part rejected' : 'Rejected'}</span>}</td>
          <td className="row-act">{x.status === 'posted' && <button className="btn t" onClick={() => { setCx(x); setWhy(''); }}>Cancel</button>}</td></tr>)
          : <tr><td colSpan={5} className="empty">None in this period.</td></tr>}</tbody></table></div>
        {cx && <><div className="fg one"><label className="fld"><span>Reason for cancelling {cx.number} <i>*</i></span><input className="in" autoFocus value={why} onChange={e => setWhy(e.target.value)} /></label></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCx(null)}>Back</button><button className="btn p" disabled={!why.trim()} onClick={cancel}>Cancel Inspection</button></div></>}</div></div>
    </div>}

    {t === 'QCP1' && <div className="ent">
      <div className="col view"><div className="cd"><h2 data-sn="1">Plans</h2><div className="tw"><table className="rp"><thead><tr><th>Item</th><th>When</th><th>Checks</th><th className="num">Sample</th><th></th></tr></thead>
        <tbody>{plans?.length ? plans.map((x: any) => <tr key={x.id}><td><b>{x.item}</b></td><td>{[x.on_receipt && 'Receipt', x.on_production && 'Production'].filter(Boolean).join(', ')}</td>
          <td>{x.parameters.map((p: any) => `${p.name} (${lim(p)}${p.unit ? ' ' + p.unit : ''})`).join('; ')}</td><td className="num">{x.sample_pct ? x.sample_pct + '%' : 'All'}</td>
          <td className="row-act"><button className="btn t" onClick={() => { setErr(''); setPlan({ ...x, parameters: [...x.parameters, {}] }); }}>Edit</button><button className="btn t" onClick={() => delPlan(x)}>Remove</button></td></tr>)
          : <tr><td colSpan={5} className="empty">No plans yet.</td></tr>}</tbody></table></div>
        <div className="foot"><span className="r"></span><button className="btn p" onClick={() => { setErr(''); setPlan({ item_id: '', on_receipt: true, on_production: false, sample_pct: '', parameters: [{}, {}] }); }}>New Plan</button></div></div></div>
      {plan && <div className="col view"><div className="cd"><h2 data-sn="2">Inspection Plan</h2><div className="fg">
        <label className="fld"><span>Item <i>*</i></span><select className="in" value={plan.item_id} disabled={!!plan.id} onChange={e => setPlan({ ...plan, item_id: e.target.value })}><option value="">Choose…</option>{goods.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label className="fld"><span>Sample %</span><input className="in num" inputMode="decimal" placeholder="All" value={plan.sample_pct ?? ''} onChange={e => setPlan({ ...plan, sample_pct: e.target.value })} /></label>
        <label className="chkl fl"><input type="checkbox" checked={plan.on_receipt} onChange={e => setPlan({ ...plan, on_receipt: e.target.checked })} />Inspect on receipt</label>
        <label className="chkl fl"><input type="checkbox" checked={plan.on_production} onChange={e => setPlan({ ...plan, on_production: e.target.checked })} />Inspect after production</label>
      </div>
        <div className="tw"><table className="rp"><thead><tr><th>Parameter</th><th>Pass / Fail</th><th className="num">Min</th><th className="num">Max</th><th>Unit</th></tr></thead>
          <tbody>{plan.parameters.map((p: any, k: number) => { const upd = (x: any) => setPlan({ ...plan, parameters: plan.parameters.map((q: any, j: number) => j === k ? { ...q, ...x } : q) });
            return <tr key={k}><td><input className="in" aria-label={`Parameter name, row ${k + 1}`} placeholder="e.g. Thickness" value={p.name || ''} onChange={e => upd({ name: e.target.value })} /></td><td><input type="checkbox" aria-label={`Pass or fail only, row ${k + 1}`} checked={!!p.check} onChange={e => upd({ check: e.target.checked })} /></td>
              <td><input className="in num" aria-label={`Minimum, row ${k + 1}`} placeholder="Min" disabled={p.check} value={p.min ?? ''} onChange={e => upd({ min: e.target.value })} /></td><td><input className="in num" aria-label={`Maximum, row ${k + 1}`} placeholder="Max" disabled={p.check} value={p.max ?? ''} onChange={e => upd({ max: e.target.value })} /></td>
              <td><input className="in" aria-label={`Unit, row ${k + 1}`} placeholder="mm, kg…" disabled={p.check} value={p.unit || ''} onChange={e => upd({ unit: e.target.value })} /></td></tr>; })}</tbody></table></div>
        {err && <ul className="errs"><li>{err}</li></ul>}
        <div className="foot"><button className="btn" onClick={() => setPlan({ ...plan, parameters: [...plan.parameters, {}] })}>Add Parameter</button><span className="r"></span>
          <button className="btn" onClick={() => setPlan(null)}>Back</button><button className="btn p" disabled={!plan.item_id} onClick={savePlan}>Save Plan</button></div></div></div>}
    </div>}

    {t === 'QCR1' && sum && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Waiting for inspection</span><b>{sum.pending}</b></div><div className="cd"><span>Waiting over 7 days</span><b>{sum.pending_old}</b></div>
        <div className="cd"><span>Lots inspected</span><b>{sum.items.reduce((a: number, x: any) => a + x.lots, 0)}</b></div></div>
      {(['suppliers', 'items'] as const).map(k => <div className="cd" key={k}><h2 data-sn="1">{k === 'suppliers' ? 'By Supplier' : 'By Item'}</h2><div className="tw"><table className="rp"><thead><tr><th>{k === 'suppliers' ? 'Supplier' : 'Item'}</th><th className="num">Lots</th><th className="num">Received</th><th className="num">Rejected</th><th className="num">Rejection %</th><th className="num">Failed Lots</th><th className="num">On Deviation</th></tr></thead>
        <tbody>{sum[k].length ? sum[k].map((r: any) => <tr key={r.key}><td><b>{r.name}</b></td><td className="num">{r.lots}</td><td className="num">{q3(r.received)}</td><td className="num">{q3(r.rejected)}</td>
          <td className="num"><span className={'pill ' + (r.rate > 5 ? 'bad' : r.rate > 0 ? 'warn' : 'ok')}>{r.rate}%</span></td><td className="num">{r.failed}</td><td className="num">{r.deviations || ''}</td></tr>)
          : <tr><td colSpan={7} className="empty">No inspections in this period.</td></tr>}</tbody></table></div></div>)}
    </div>}
  </div>;
}
