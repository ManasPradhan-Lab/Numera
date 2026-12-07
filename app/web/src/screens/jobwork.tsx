// JW01 Job Work Out, JW02 Job Work In, IT04 Form GST ITC-04 (MFG-04).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const q3 = (n: number) => (n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const today = () => new Date().toLocaleDateString('en-CA');
const TABS: Record<string, string> = { JW01: 'Job Work Out', JW02: 'Job Work In', IT04: 'ITC-04' };
const pill = (s: string) => s === 'Settled' || s === 'Returned' ? 'ok' : s === 'Cancelled' ? '' : 'info';

export function JobWork({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'JW01';
  const { data: out, reload: reOut } = useLoad<any[]>(t === 'JW01' ? '/api/jobwork/out' : null);
  const { data: inn, reload: reIn } = useLoad<any[]>(t === 'JW02' ? '/api/jobwork/in' : null);
  const { data: ledgers } = useLoad<any[]>(t !== 'IT04' ? '/api/ledgers' : null);
  const { data: items } = useLoad<any[]>(t === 'JW01' ? '/api/items' : null);
  const fy0 = (() => { const d = today(); return +d.slice(5, 7) >= 4 ? +d.slice(0, 4) : +d.slice(0, 4) - 1; })();
  const [per, setPer] = useState({ fy: fy0, half: 0 });
  const { data: r4, err: e4 } = useLoad<any>(t === 'IT04' ? `/api/itc04?fy=${per.fy}&half=${per.half}` : null);
  const [form, setForm] = useState<any>(null); const [rec, setRec] = useState<any>(null); const [err, setErr] = useState('');
  const [cx, setCx] = useState<any>(null); const [why, setWhy] = useState('');
  const goods = (items || []).filter((i: any) => !i.is_service && i.is_active !== false);
  // UX-11: only parties (suppliers first for a job worker, customers first for a principal), not P&L, tax or bank ledgers.
  const isParty = (l: any) => ['sd', 'sc'].includes(l.group_code) || /debtor|creditor/i.test(l.group_name || '');
  const parties = (ledgers || []).filter(isParty).sort((a: any, b: any) => { const first = t === 'JW01' ? 'sc' : 'sd'; return (a.group_code === first ? 0 : 1) - (b.group_code === first ? 0 : 1) || a.name.localeCompare(b.name); });

  const newForm = () => { setErr(''); setRec(null); setForm({ date: today(), party_id: '', nature: '', their_no: '', lines: [{}, {}] }); };
  const saveForm = async () => {
    try {
      const body = { ...form, lines: form.lines.filter((l: any) => t === 'JW01' ? l.item_id : l.description) };
      const r = await send('POST', t === 'JW01' ? '/api/jobwork/out/challans' : '/api/jobwork/in/receipts', body);
      toast(`${r.number} saved`); setForm(null); t === 'JW01' ? reOut() : reIn();
    } catch (e: any) { setErr(e.message); }
  };
  const startRec = (d: any) => { setErr(''); setForm(null); setRec({ doc: d, date: today(), their_no: '', their_date: '', job_charges: '', used: Object.fromEntries(d.lines.map((l: any) => [l.line_no, { qty: '', waste: '' }])), made: [{}] }); };
  const saveRec = async () => {
    try {
      const lines = Object.entries(rec.used).map(([k, v]: any) => ({ line_no: Number(k), qty: Number(v.qty || 0), waste: Number(v.waste || 0) })).filter(x => x.qty || x.waste);
      const r = t === 'JW01' ? await send('POST', '/api/jobwork/out/receipts', { challan_id: rec.doc.id, date: rec.date, their_no: rec.their_no, their_date: rec.their_date || undefined, job_charges: rec.job_charges, used: lines, made: rec.made.filter((m: any) => m.item_id) })
        : await send('POST', '/api/jobwork/in/returns', { challan_id: rec.doc.id, date: rec.date, lines });
      toast(`${r.number} saved`); setRec(null); t === 'JW01' ? reOut() : reIn();
    } catch (e: any) { setErr(e.message); }
  };
  const cancel = async () => { try { await send('POST', `/api/jobwork/${cx.id}/cancel`, { reason: why }); toast(`${cx.number} cancelled`); setCx(null); setWhy(''); t === 'JW01' ? reOut() : reIn(); } catch (e: any) { toast(e.message); } };
  const exp = () => { if (!r4) return;
    csv(`ITC-04 Table 4 ${r4.label}`, [['GSTIN of job worker', 'State', 'Challan No', 'Challan Date', 'Description', 'UQC', 'Quantity', 'Taxable Value', 'Type of Goods'], ...r4.table4.map((x: any) => [x.gstin || '', x.state || '', x.challan_no, x.challan_date, x.item, x.uqc, x.qty, x.value, x.goods_type === 'capital' ? 'Capital Goods' : 'Inputs'])]);
    csv(`ITC-04 Table 5A ${r4.label}`, [['GSTIN of job worker', 'State', 'Original Challan No', 'Original Challan Date', 'Job Worker Challan No', 'Job Worker Challan Date', 'Nature of Job Work', 'Description', 'UQC', 'Quantity', 'Losses and Wastes'],
      ...r4.table5a.map((x: any) => [x.gstin || '', x.state || '', x.challan_no, x.challan_date, x.jw_challan_no || x.receipt_no, x.jw_challan_date || x.receipt_date, x.nature || '', x.item, x.uqc, x.qty, x.waste])]); };
  const list = t === 'JW01' ? out : inn;

  return <div>
    <div className="path">{t === 'IT04' ? 'GST › Returns' : 'Inventory › Manufacturing'} › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'JW01' ? 'Goods sent to job workers on a delivery challan stay your stock, in a godown kept for each job worker. Record what comes back made, returned as it was, or lost as waste. Inputs must come back within 1 year and capital goods within 3 years; after that the sending is a supply on the day sent.'
      : t === 'JW02' ? 'Goods received from principals for job work. They are not your stock: this register shows what you hold and what went back. Bill your job charges as a sales invoice of the service.'
      : 'Form GST ITC-04: goods sent to job workers (Table 4) and received back (Table 5A). Annual for turnover up to ₹5 crore, half-yearly above it (from the previous year’s turnover in GST settings).'}</p></div>
      <div className="tools rp-bar">{t === 'IT04' ? <><select className="in" value={per.fy} onChange={e => setPer({ ...per, fy: +e.target.value })}>{[fy0 - 1, fy0, fy0 + 1].map(y => <option key={y} value={y}>FY {y}-{String(y + 1).slice(2)}</option>)}</select>
        <select className="in" value={per.half} onChange={e => setPer({ ...per, half: +e.target.value })}><option value={0}>Whole year</option><option value={1}>Apr–Sep</option><option value={2}>Oct–Mar</option></select>
        <button className="btn" onClick={exp} disabled={!r4}>Export</button></> : <button className="btn p" onClick={newForm}>{t === 'JW01' ? 'Send Goods' : 'Receive Goods'}</button>}</div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>
    {e4 && <div className="cd empty">{e4}</div>}

    {t !== 'IT04' && <div className="ent">
      <div className="col view">
        {form && <div className="cd"><h2 data-sn="1">{t === 'JW01' ? 'Delivery Challan to Job Worker' : 'Goods Received for Job Work'}</h2><div className="fg">
          <label className="fld"><span>{t === 'JW01' ? 'Job Worker' : 'Principal'} <i>*</i></span><select className="in" value={form.party_id} onChange={e => setForm({ ...form, party_id: e.target.value })}><option value="">Choose…</option>{parties.map((l: any) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          <label className="fld"><span>Date</span><DateInput className="in" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></label>
          <label className="fld"><span>Nature of Job Work</span><input className="in" value={form.nature} onChange={e => setForm({ ...form, nature: e.target.value })} /></label>
          {t === 'JW02' && <label className="fld"><span>Their Challan No</span><input className="in" value={form.their_no} onChange={e => setForm({ ...form, their_no: e.target.value })} /></label>}
        </div>
          <div className="tw"><table className="rp"><thead><tr><th>{t === 'JW01' ? 'Item' : 'Description'}</th><th className="num">Qty</th><th>{t === 'JW01' ? 'Type' : 'Unit'}</th></tr></thead>
            <tbody>{form.lines.map((l: any, k: number) => { const upd = (x: any) => setForm({ ...form, lines: form.lines.map((q: any, j: number) => j === k ? { ...q, ...x } : q) });
              return <tr key={k}><td>{t === 'JW01' ? <select className="in" value={l.item_id || ''} onChange={e => upd({ item_id: e.target.value })}><option value="">Choose…</option>{goods.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
                : <input className="in" value={l.description || ''} onChange={e => upd({ description: e.target.value })} />}</td>
                <td><input className="in num" inputMode="decimal" value={l.qty || ''} onChange={e => upd({ qty: e.target.value })} /></td>
                <td>{t === 'JW01' ? <select className="in" value={l.goods_type || 'inputs'} onChange={e => upd({ goods_type: e.target.value })}><option value="inputs">Inputs</option><option value="capital">Capital goods</option></select>
                  : <input className="in" value={l.uqc || ''} placeholder="NOS" onChange={e => upd({ uqc: e.target.value })} />}</td></tr>; })}</tbody></table></div>
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><button className="btn" onClick={() => setForm({ ...form, lines: [...form.lines, {}] })}>Add Line</button><span className="r"></span><button className="btn" onClick={() => setForm(null)}>Back</button><button className="btn p" disabled={!form.party_id} onClick={saveForm}>Save</button></div></div>}

        {rec && <div className="cd"><h2 data-sn="2">{t === 'JW01' ? 'Receive from Job Worker' : 'Return to Principal'} · {rec.doc.number}</h2><div className="fg">
          <label className="fld"><span>Date</span><DateInput className="in" value={rec.date} onChange={e => setRec({ ...rec, date: e.target.value })} /></label>
          {t === 'JW01' && <><label className="fld"><span>Job Worker’s Challan No</span><input className="in" value={rec.their_no} onChange={e => setRec({ ...rec, their_no: e.target.value })} /></label>
            <label className="fld"><span>Their Challan Date</span><DateInput className="in" value={rec.their_date} onChange={e => setRec({ ...rec, their_date: e.target.value })} /></label>
            <label className="fld"><span>Job Charges to Add to Cost ₹</span><input className="in num" inputMode="decimal" value={rec.job_charges} onChange={e => setRec({ ...rec, job_charges: e.target.value })} /></label></>}
        </div>
          <div className="tw"><table className="rp"><thead><tr><th>Sent</th><th className="num">Balance</th><th className="num">{t === 'JW01' ? 'Used or Back' : 'Returned'}</th><th className="num">Waste</th></tr></thead>
            <tbody>{rec.doc.lines.filter((l: any) => l.balance > 0).map((l: any) => { const u = rec.used[l.line_no]; const upd = (x: any) => setRec({ ...rec, used: { ...rec.used, [l.line_no]: { ...u, ...x } } });
              return <tr key={l.line_no}><td>{l.item || l.description}</td><td className="num">{q3(l.balance)} {l.uqc}</td><td><input className="in num" inputMode="decimal" value={u.qty} onChange={e => upd({ qty: e.target.value })} /></td>
                <td><input className="in num" inputMode="decimal" value={u.waste} onChange={e => upd({ waste: e.target.value })} /></td></tr>; })}</tbody></table></div>
          {t === 'JW01' && <div className="tw"><table className="rp"><thead><tr><th>Goods Made (leave empty if coming back as sent)</th><th className="num">Qty</th></tr></thead>
            <tbody>{rec.made.map((m: any, k: number) => { const upd = (x: any) => setRec({ ...rec, made: rec.made.map((q: any, j: number) => j === k ? { ...q, ...x } : q) });
              return <tr key={k}><td><select className="in" value={m.item_id || ''} onChange={e => upd({ item_id: e.target.value })}><option value="">None</option>{goods.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></td>
                <td><input className="in num" inputMode="decimal" value={m.qty || ''} onChange={e => upd({ qty: e.target.value })} /></td></tr>; })}</tbody></table></div>}
          {err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot">{t === 'JW01' && <button className="btn" onClick={() => setRec({ ...rec, made: [...rec.made, {}] })}>Add Item Made</button>}<span className="r"></span><button className="btn" onClick={() => setRec(null)}>Back</button><button className="btn p" onClick={saveRec}>Save</button></div></div>}
      </div>
      <div className="col view"><div className="cd"><h2 data-sn="3">{t === 'JW01' ? 'Challans' : 'Goods Held'}</h2><div className="tw"><table className="rp"><thead><tr><th>Number</th><th>Goods</th><th>State</th><th></th></tr></thead>
        <tbody>{list?.length ? [...list].reverse().map((d: any) => <tr key={d.id}><td><b>{d.number}</b><small>{ddmmyyyy(d.date)} · {d.party}{d.due && d.state !== 'Settled' ? ` · due ${ddmmyyyy(d.due)}` : ''}</small></td>
          <td>{d.lines.map((l: any) => `${l.item || l.description}: ${q3(l.balance)} of ${q3(l.qty)} ${l.uqc}`).join('; ')}</td>
          <td><span className={'pill ' + (d.overdue ? 'bad' : pill(d.state))}>{d.overdue ? 'Overdue: deemed supply' : d.state}</span></td>
          <td className="row-act">{d.status === 'posted' && d.lines.some((l: any) => l.balance > 0) && <button className="btn t" onClick={() => startRec(d)}>{t === 'JW01' ? 'Receive' : 'Return'}</button>}
            {d.status === 'posted' && <button className="btn t" onClick={() => { setCx(d); setWhy(''); }}>Cancel</button>}</td></tr>)
          : <tr><td colSpan={4} className="empty">{list ? 'None yet.' : 'Loading…'}</td></tr>}</tbody></table></div>
        {cx && <><div className="fg one"><label className="fld"><span>Reason for cancelling {cx.number} <i>*</i></span><input className="in" autoFocus value={why} onChange={e => setWhy(e.target.value)} /></label></div>
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setCx(null)}>Back</button><button className="btn p" disabled={!why.trim()} onClick={cancel}>Cancel Document</button></div></>}</div></div>
    </div>}

    {t === 'IT04' && r4 && <div className="cd-stack">
      <div className="rp-cards"><div className="cd"><span>Period ({r4.frequency})</span><b>{r4.label}</b></div><div className="cd"><span>Due by</span><b>{ddmmyyyy(r4.due)}</b></div>
        <div className="cd"><span>Overdue with job workers</span><b>{r4.overdue.length}</b></div></div>
      {r4.missing_gstin.length > 0 && <div className="cd"><p className="note cd-pad">Job worker GSTIN missing on {r4.missing_gstin.join(', ')}. Add it in the ledger (state is enough if unregistered).</p></div>}
      <div className="cd"><h2 data-sn="4">Table 4: Sent to Job Workers</h2><div className="tw"><table className="rp"><thead><tr><th>Challan</th><th>Job Worker GSTIN</th><th>Goods</th><th className="num">Qty</th><th className="num">Taxable Value ₹</th><th>Type</th></tr></thead>
        <tbody>{r4.table4.length ? r4.table4.map((x: any, k: number) => <tr key={k}><td><b>{x.challan_no}</b><small>{ddmmyyyy(x.challan_date)}</small></td><td>{x.gstin || <span className="pill warn">State {x.state || '?'}</span>}</td><td>{x.item}</td>
          <td className="num">{q3(x.qty)} {x.uqc}</td><td className="num">{f2(x.value)}</td><td>{x.goods_type === 'capital' ? 'Capital goods' : 'Inputs'}</td></tr>) : <tr><td colSpan={6} className="empty">Nothing sent in this period.</td></tr>}</tbody></table></div></div>
      <div className="cd"><h2 data-sn="5">Table 5A: Received Back</h2><div className="tw"><table className="rp"><thead><tr><th>Original Challan</th><th>Job Worker’s Challan</th><th>Goods</th><th className="num">Qty</th><th className="num">Waste</th><th>Nature</th></tr></thead>
        <tbody>{r4.table5a.length ? r4.table5a.map((x: any, k: number) => <tr key={k}><td><b>{x.challan_no}</b><small>{ddmmyyyy(x.challan_date)}</small></td><td>{x.jw_challan_no || x.receipt_no}<small>{ddmmyyyy(x.jw_challan_date || x.receipt_date)}</small></td>
          <td>{x.item}</td><td className="num">{q3(x.qty)} {x.uqc}</td><td className="num">{x.waste ? q3(x.waste) : ''}</td><td>{x.nature}</td></tr>) : <tr><td colSpan={6} className="empty">Nothing received in this period.</td></tr>}</tbody></table></div></div>
      {r4.overdue.length > 0 && <div className="cd"><h2 data-sn="6">Overdue: Treat as Supply</h2><div className="tw"><table className="rp"><thead><tr><th>Challan</th><th>Job Worker</th><th>Goods</th><th className="num">Still There</th><th className="num">Value ₹</th><th>Due Was</th></tr></thead>
        <tbody>{r4.overdue.map((x: any, k: number) => <tr key={k}><td><b>{x.challan_no}</b><small>{ddmmyyyy(x.date)}</small></td><td>{x.party}</td><td>{x.item}</td><td className="num">{q3(x.balance)} {x.uqc}</td><td className="num">{f2(x.value)}</td><td>{ddmmyyyy(x.due)}</td></tr>)}</tbody></table></div>
        <p className="note">Raise a tax invoice dated the day the goods were sent and pay tax with interest, then receive the goods as returned when they come back.</p></div>}
    </div>}
  </div>;
}
