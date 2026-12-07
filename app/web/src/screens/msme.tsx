// MSM1 MSME Payments, MSM2 Tax Disallowance (43B(h)), MSM3 MSME Form I (PUR-21).
import { useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { csv } from '../lib/report';
import type { Ctx } from '../shell/Shell';

const f2 = (n: number) => (n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TABS: Record<string, string> = { MSM1: 'MSME Payments', MSM2: 'Tax Disallowance', MSM3: 'MSME Form I' };
const ST: Record<string, [string, string]> = { over: ['bad', 'Late'], soon: ['warn', 'Due soon'], ok: ['ok', 'In time'], disallowed: ['bad', 'Disallowed'], at_risk: ['warn', 'Pay by due date'], paid_in_time: ['ok', 'Paid in time'] };
const MS: Record<string, string> = { micro: 'Micro', small: 'Small', medium: 'Medium' };

export function MsmeScreens({ tab, go, toast }: Ctx) {
  const t = tab && TABS[tab] ? tab : 'MSM1';
  const [to, setTo] = useState(''); const [fy, setFy] = useState(''); const [rate, setRate] = useState('25.17'); const [period, setPeriod] = useState('');
  const tr = useLoad<any>(t === 'MSM1' ? `/api/msme/tracker${to ? '?to=' + to : ''}` : null);
  const dis = useLoad<any>(t === 'MSM2' ? `/api/msme/disallowance?tax_rate=${encodeURIComponent(rate)}${fy ? '&fy=' + encodeURIComponent(fy) : ''}` : null);
  const f1 = useLoad<any>(t === 'MSM3' ? `/api/msme/form1${period ? '?period=' + period : ''}` : null);
  const [chk, setChk] = useState<any>(null); const [err, setErr] = useState(''); const [only, setOnly] = useState('');
  const saveChk = async () => { try { await send('POST', `/api/msme/suppliers/${chk.id}/checked`, chk); toast(`${chk.name}: saved as checked today`); setChk(null); setErr(''); tr.reload(); } catch (e: any) { setErr(e.message); } };
  const reason = async (r: any, text: string) => { if (text === r.reason) return; try { await send('PUT', '/api/msme/form1/reason', { period: f1.data.period, ledger_id: r.ledger_id, reason: text }); toast('Reason saved'); f1.reload(); } catch (e: any) { toast(e.message); } };
  const remind = async () => { try { const r = await send('POST', '/api/msme/remind', {}); toast(r.sent.length ? `${r.sent.length} reminder${r.sent.length > 1 ? 's' : ''} sent to phones` : 'Nothing new to remind'); } catch (e: any) { toast(e.message); } };
  const bills: any[] = tr.data ? tr.data.bills.filter((b: any) => !only || b.status === only) : [];

  return <div>
    <div className="path">Accounting › Tax Compliance › <b>{TABS[t]}</b></div>
    <div className="ph"><div><h1>{TABS[t]}</h1><p>{t === 'MSM1' ? 'Micro and small suppliers (manufacturing or services) must be paid within the agreed days, at most 45 (15 when nothing is agreed). Until paid, the expense is not allowed for income tax; interest at three times the bank rate runs from the day after.'
      : t === 'MSM2' ? 'Bills of the year to micro and small suppliers not paid by their due date are not allowed as an expense this year (section 37 of the Income-tax Act 2025, earlier section 43B(h)); they are allowed in the year they are paid. For the tax audit report.'
      : 'Companies file MSME Form I with the MCA each half-year: amounts due to micro and small suppliers for more than 45 days, with the reasons.'}</p></div>
      <div className="tools rp-bar">
        {t === 'MSM1' && <><select className="in" value={only} onChange={e => setOnly(e.target.value)}><option value="">All open bills</option><option value="over">Late</option><option value="soon">Due within 7 days</option><option value="ok">In time</option></select><DateInput className="in" title="As on" value={to} onChange={e => setTo(e.target.value)} /><button className="btn" onClick={remind}>Send Reminders Now</button></>}
        {t === 'MSM2' && <><input className="in" title="Financial year" value={fy} placeholder={'Year ' + (dis.data?.fy || '2026-27')} onChange={e => setFy(e.target.value)} />
          <input className="in num" title="Tax rate %" inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} />
          {dis.data && <button className="btn" onClick={() => csv(`msme-disallowance-${dis.data.fy}`, [['Supplier', 'Udyam', 'Bill', 'Date', 'Due', 'Status', 'Amount'], ...dis.data.rows.map((r: any) => [r.supplier, r.udyam || '', r.bill, ddmmyyyy(r.date), ddmmyyyy(r.due), ST[r.status][1], r.amount])])}>Export</button>}</>}
        {t === 'MSM3' && <><select className="in" value={period || f1.data?.period || ''} onChange={e => setPeriod(e.target.value)}>{(() => { const y = new Date().getFullYear(); return [`${y - 1}-03-31`, `${y - 1}-09-30`, `${y}-03-31`, `${y}-09-30`].map(d => <option key={d} value={d}>Half-year to {ddmmyyyy(d)}</option>); })()}</select>
          {f1.data && <button className="btn" onClick={() => csv(`msme-form-1-${f1.data.period}`, [['Supplier', 'Udyam', 'Micro/Small', 'Amount due', 'Due since', 'Reason for delay'], ...f1.data.rows.map((r: any) => [r.supplier, r.udyam || '', MS[r.msme], r.amount, ddmmyyyy(r.since), r.reason])])}>Export</button>}</>}
      </div></div>
    <div className="cd"><div className="tabs">{Object.entries(TABS).map(([k, n]) => <button key={k} className={k === t ? 'on' : ''} onClick={() => k !== t && go(k)}>{n}</button>)}</div></div>

    {t === 'MSM1' && tr.data && <>
      <section className="kp">
        {[['Late', tr.data.totals.over], ['Due in 7 days', tr.data.totals.soon], ['Open with MSMEs', tr.data.totals.open], [`Interest so far (${tr.data.rate ? tr.data.rate + '%' : 'set the bank rate'})`, tr.data.totals.interest]].map(([l, v]: any) =>
          <div key={l}><small>{l}</small><b>₹{f2(v)}</b></div>)}
      </section>
      <div className="ent"><div className="col view"><div className="cd"><h2 data-sn="1">Open Bills</h2><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>Bill</th><th>Date</th><th>Due</th><th className="num">Days left</th><th className="num">Amount ₹</th><th className="num">Interest ₹</th><th>Status</th></tr></thead>
        <tbody>{bills.length ? bills.map((b: any, i: number) => <tr key={i} className="click" onClick={() => go('PV01')}><td><b>{b.supplier}</b><small>{MS[b.msme]}{b.udyam ? ' · ' + b.udyam : ''} · {b.limit} days</small></td><td className="code">{b.bill}</td><td>{ddmmyyyy(b.date)}</td><td>{ddmmyyyy(b.due)}</td>
          <td className="num">{b.left}</td><td className="num">{f2(b.amount)}</td><td className="num">{b.interest ? f2(b.interest) : ''}</td><td><span className={'pill ' + ST[b.status][0]}>{ST[b.status][1]}</span></td></tr>)
          : <tr><td colSpan={8} className="empty">No open bills with micro or small suppliers.</td></tr>}</tbody></table></div></div>
        <div className="cd"><h2 data-sn="2">Supplier Checks</h2><div className="cd-pad">
          {[['unknown', 'MSME status not known: ask them or check the Udyam portal', tr.data.checks.unknown], ['noUdyam', 'Micro or small without a Udyam number', tr.data.checks.noUdyam], ['traders', 'Registered as traders: outside the 45-day rule', tr.data.checks.traders]].map(([k, l, list]: any) =>
            <div key={k}><p className="note">{l} ({list.length})</p><p>{list.slice(0, 30).map((s: any) => <button key={s.id} className="btn t" onClick={() => { setErr(''); setChk({ id: s.id, name: s.name, msme_type: 'micro', msme_activity: 'manufacturing', udyam_no: '' }); }}>{s.name}</button>)}</p></div>)}
        </div></div></div>
        {chk && <div className="col view"><div className="cd"><h2 data-sn="3">Checked on Udyam: {chk.name}</h2><div className="fg">
          <label className="fld"><span>Status</span><select className="in" value={chk.msme_type} onChange={e => setChk({ ...chk, msme_type: e.target.value })}><option value="micro">Micro</option><option value="small">Small</option><option value="medium">Medium</option><option value="none">Not MSME</option></select></label>
          {chk.msme_type !== 'none' && <label className="fld"><span>Registered for</span><select className="in" value={chk.msme_activity} onChange={e => setChk({ ...chk, msme_activity: e.target.value })}><option value="manufacturing">Manufacturing</option><option value="services">Services</option><option value="trading">Trading</option></select></label>}
          {chk.msme_type !== 'none' && <label className="fld"><span>Udyam number</span><input className="in" value={chk.udyam_no} placeholder="UDYAM-MH-26-0012345" maxLength={19} onChange={e => setChk({ ...chk, udyam_no: e.target.value.toUpperCase() })} /></label>}
        </div>{err && <ul className="errs"><li>{err}</li></ul>}
          <div className="foot"><span className="r"></span><button className="btn" onClick={() => setChk(null)}>Close</button><button className="btn p" onClick={saveChk}>Save as Checked</button></div></div></div>}
      </div></>}

    {t === 'MSM2' && dis.data && <>
      <section className="kp">
        <div><small>Disallowed {dis.data.fy}</small><b>₹{f2(dis.data.totals.disallowed)}</b></div>
        <div><small>Tax it costs at {dis.data.taxRate}%</small><b>₹{f2(dis.data.totals.tax)}</b></div>
        <div><small>Still time to pay</small><b>₹{f2(dis.data.totals.atRisk)}</b></div>
        <div><small>Paid in time after year end</small><b>₹{f2(dis.data.totals.paidInTime)}</b></div>
      </section>
      <div className="cd"><h2 data-sn="4">Bills of {ddmmyyyy(dis.data.from)} to {ddmmyyyy(dis.data.to)}</h2><div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>Bill</th><th>Date</th><th>Due</th><th className="num">Amount ₹</th><th>Status</th></tr></thead>
        <tbody>{dis.data.rows.length ? dis.data.rows.map((r: any, i: number) => <tr key={i}><td><b>{r.supplier}</b><small>{r.udyam || 'No Udyam number'}</small></td><td className="code">{r.bill}</td><td>{ddmmyyyy(r.date)}</td><td>{ddmmyyyy(r.due)}</td><td className="num">{f2(r.amount)}</td><td><span className={'pill ' + ST[r.status][0]}>{ST[r.status][1]}</span></td></tr>)
          : <tr><td colSpan={6} className="empty">Nothing to disallow: every bill was paid in time.</td></tr>}</tbody></table></div><p className="cd-pad note">{dis.data.note}</p></div></>}

    {t === 'MSM3' && f1.data && <div className="cd"><h2 data-sn="5">{f1.data.half} · due with MCA by {ddmmyyyy(f1.data.due)}</h2>
      {!f1.data.applies && <p className="cd-pad note">MSME Form I is filed by companies. This business is not a company, so this list is for your own follow-up.</p>}
      <div className="tw"><table className="rp"><thead><tr><th>Supplier</th><th>Udyam</th><th className="num">Amount due ₹</th><th>Due since</th><th>Reason for delay</th></tr></thead>
        <tbody>{f1.data.rows.length ? f1.data.rows.map((r: any) => <tr key={r.ledger_id}><td><b>{r.supplier}</b><small>{MS[r.msme]} · {r.bills} bill{r.bills > 1 ? 's' : ''}</small></td><td className="code">{r.udyam || '—'}</td><td className="num">{f2(r.amount)}</td><td>{ddmmyyyy(r.since)}</td>
          <td><input className="in" defaultValue={r.reason} placeholder="e.g. Quality dispute, goods returned" onBlur={e => reason(r, e.target.value.trim())} /></td></tr>)
          : <tr><td colSpan={5} className="empty">Nothing due beyond 45 days on {ddmmyyyy(f1.data.period)}: file a nil return if your company files Form I.</td></tr>}</tbody></table></div></div>}
  </div>;
}
