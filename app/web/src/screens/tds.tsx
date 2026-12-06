// TD01 TDS and TCS: what was deducted on bills (section 393) and collected on sales (section 394), each party's year
// against the limits, and lower or nil deduction certificates (section 395).
import { useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy } from '../lib/ui';
import { usePeriod, PeriodBar, csv, plain } from '../lib/report';
import { openInvoicePrint } from './invoice';
import type { Ctx } from '../shell/Shell';

const REASON: Record<string, [string, string]> = { normal: ['Normal rate', 'ok'], below_limit: ['Below limit', 'info'], limit_crossed: ['Limit crossed', 'warn'], no_pan: ['No PAN: higher rate', 'bad'], lower_cert: ['Lower certificate', 'info'] };
const today = () => new Date().toLocaleDateString('en-CA');

export function Tds({ toast, go }: Ctx) {
  const { p, setP, qs, ready } = usePeriod(); const [tab, setTab] = useState('register'); const [kind, setKind] = useState('');
  const { data: r, err } = useLoad<any>(ready && tab === 'register' ? `/api/tds/register?${qs}${kind ? '&kind=' + kind : ''}` : null);
  const { data: lim } = useLoad<any>(tab === 'limits' ? `/api/tds/limits?on=${p.to || today()}` : null);
  const { data: certs, reload: reCerts } = useLoad<any[]>(tab === 'certs' ? '/api/tds/certs' : null);
  const { data: natures } = useLoad<any[]>('/api/tds/natures'); const { data: ledgers } = useLoad<any[]>('/api/ledgers');
  const [f, setF] = useState({ party: '', nature: 'professional', cert_no: '', rate: '', valid_from: today(), valid_to: '', limit_amount: '' }); const [ferr, setFerr] = useState('');
  const withPan = useMemo(() => (ledgers || []).filter(l => l.pan && ['Sundry Creditors', 'Sundry Debtors'].includes(l.group_name)), [ledgers]);
  const P = withPan.find(l => l.name.toLowerCase() === f.party.trim().toLowerCase());
  const addCert = async () => { try { await send('POST', '/api/tds/certs', { ...f, party_id: P?.id }); toast(`Certificate ${f.cert_no} saved`); setF({ ...f, party: '', cert_no: '', rate: '', limit_amount: '' }); setFerr(''); reCerts(); } catch (e: any) { setFerr(e.message); } };
  const delCert = async (x: any) => { try { await send('DELETE', `/api/tds/certs/${x.id}`); toast('Certificate removed'); reCerts(); } catch (e: any) { toast(e.message); } };
  const exp = () => r && csv(`TDS and TCS ${r.from} to ${r.to}`, [['Date', 'Voucher', 'Bill No.', 'Party', 'PAN', 'Kind', 'Section', 'Payment code', 'Amount', 'Taxed on', 'Rate %', 'Tax', 'Why', 'Certificate'],
    ...r.rows.map((x: any) => [x.date, x.number, x.ref_no, x.party, x.pan || 'PANNOTAVBL', x.kind.toUpperCase(), x.section, x.pay_code, x.amount_paid, x.base, x.rate, x.tax, REASON[x.reason]?.[0], x.cert_no])]);
  return <div>
    <div className="path">GST › Other Tax › <b>TDS and TCS</b></div>
    <div className="ph"><div><h1>TDS and TCS</h1><p>TDS is worked out on each supplier’s bill from the nature set on the party (LD01), on the value before GST, with the yearly limits, the higher rate without a PAN and any lower deduction certificate. TCS is added to sales invoices for the goods in section 394. Rates are those for tax year 2026-27 under the Income-tax Act 2025.</p></div>
      {tab === 'register' && <PeriodBar p={p} setP={setP} onCsv={exp}><label className="rp-d"><span>Show</span><select className="in" value={kind} onChange={e => setKind(e.target.value)}><option value="">TDS and TCS</option><option value="tds">TDS</option><option value="tcs">TCS</option></select></label></PeriodBar>}</div>
    <div className="cd-stack">
      <div className="cd"><div className="tabs">{[['register', 'Register'], ['limits', 'Party Limits'], ['certs', 'Lower Deduction Certificates']].map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div>
        {tab === 'register' && <>{err && <p className="note cd-pad">{err}</p>}
          {r && <><div className="rp-cards cd-pad"><div className="cd"><span>TDS deducted</span><b>₹{plain(r.tds) || '0'}</b></div><div className="cd"><span>TCS collected</span><b>₹{plain(r.tcs) || '0'}</b></div>
            <div className="cd"><span>Entries without PAN</span><b className={r.no_pan ? 'neg-t' : ''}>{r.no_pan}</b></div></div>
            {r.summary.length > 0 && <div className="tw"><table className="rp"><thead><tr><th>Nature</th><th>Section</th><th className="num">Bills</th><th className="num">Amount ₹</th><th className="num">Taxed On ₹</th><th className="num">Tax ₹</th></tr></thead>
              <tbody>{r.summary.map((s: any) => <tr key={s.kind + s.nature}><td>{s.name}<small>{s.kind.toUpperCase()}</small></td><td className="code">{s.section}</td><td className="num">{s.count}</td><td className="num">{plain(s.paid)}</td><td className="num">{plain(s.base)}</td><td className="num">{plain(s.tax)}</td></tr>)}</tbody></table></div>}
            <h3 className="sub">Entries</h3>
            {r.rows.length ? <div className="tw"><table className="rp"><thead><tr><th>Date</th><th>Voucher</th><th>Party</th><th>Nature</th><th className="num">Amount ₹</th><th className="num">Taxed On ₹</th><th className="num">Rate</th><th className="num">Tax ₹</th><th>Why</th></tr></thead>
              <tbody>{r.rows.map((x: any) => <tr key={x.id}><td>{ddmmyyyy(x.date)}</td><td><button className="lnk" onClick={() => openInvoicePrint(x.voucher_id, go)}>{x.number}</button>{x.ref_no && <small>{x.ref_no}</small>}</td>
                <td>{x.party}<small className="code">{x.pan || 'No PAN'}</small></td><td>{x.nature_name}<small>{x.kind.toUpperCase()} · code {x.pay_code}</small></td>
                <td className="num">{plain(x.amount_paid)}</td><td className="num">{plain(x.base)}</td><td className="num">{x.rate}%</td><td className="num">{plain(x.tax)}</td>
                <td><span className={'pill ' + (REASON[x.reason]?.[1] || 'info')}>{REASON[x.reason]?.[0] || x.reason}</span>{x.note && <small>{x.note}</small>}</td></tr>)}</tbody></table></div>
              : <p className="note cd-pad">No TDS or TCS in this period. Set the TDS nature on supplier ledgers (LD01) and it is worked out on their bills.</p>}</>}</>}
        {tab === 'limits' && lim && <>{lim.rows.length ? <div className="tw"><table className="rp"><thead><tr><th>Party</th><th>Nature</th><th className="num">Bills</th><th className="num">This Year ₹</th><th className="num">Yearly Limit ₹</th><th className="num">Left ₹</th><th className="num">Rate</th><th className="num">Tax ₹</th></tr></thead>
          <tbody>{lim.rows.map((x: any) => <tr key={x.party_id + x.nature}><td>{x.party}<small className="code">{x.pan_ok ? x.pan : 'No valid PAN'}</small></td><td>{x.name}<small>{x.kind.toUpperCase()} · {x.section}{x.single ? ` · ₹${plain(x.single)} a bill` : ''}</small></td>
            <td className="num">{x.bills}</td><td className="num">{plain(x.paid)}</td><td className="num">{x.limit != null ? plain(x.limit) : 'None'}</td>
            <td className="num">{x.limit == null ? '' : x.crossed ? <span className="pill warn">Crossed</span> : plain(x.left)}</td><td className="num">{x.pan_ok ? x.rate + '%' : <span className="neg-t">Higher</span>}</td><td className="num">{plain(x.tax)}</td></tr>)}</tbody></table></div>
          : <p className="note cd-pad">No party has a TDS or TCS nature yet. Set it on the ledger (LD01).</p>}<p className="note cd-pad">Financial year {ddmmyyyy(lim.fy.f)} to {ddmmyyyy(lim.fy.t)}. Bills entered before the nature was set on the party are not counted.</p></>}
        {tab === 'certs' && <div className="split nt-split">
          <div>{certs?.length ? <div className="tw"><table className="rp"><thead><tr><th>Certificate</th><th>Party</th><th className="num">Rate</th><th>Valid</th><th className="num">Covers ₹</th><th className="num">Used ₹</th><th></th></tr></thead>
            <tbody>{certs.map(x => <tr key={x.id}><td className="code">{x.cert_no}</td><td>{x.party}<small>{natures?.find(n => n.key === x.nature)?.name}</small></td><td className="num">{x.rate}%</td>
              <td>{ddmmyyyy(x.valid_from)}<small>to {ddmmyyyy(x.valid_to)}</small></td><td className="num">{plain(x.limit_amount)}</td><td className="num">{plain(x.used) || '0'}</td>
              <td>{!x.used && <button className="btn t" onClick={() => delCert(x)}>Remove</button>}</td></tr>)}</tbody></table></div> : <p className="note cd-pad">No certificates entered.</p>}</div>
          <div className="cd"><h2>Add Certificate</h2><div className="fg">
            <label className="fld fl w"><span>Party <i>*</i></span><input className="in" list="nm-tds-parties" value={f.party} onChange={e => setF({ ...f, party: e.target.value })} autoComplete="off" />{P && <small className="code">{P.pan}</small>}</label>
            <label className="fld fl w"><span>Nature <i>*</i></span><select className="in" value={f.nature} onChange={e => setF({ ...f, nature: e.target.value })}>{natures?.filter(n => n.kind === 'tds').map(n => <option key={n.key} value={n.key}>{n.name}</option>)}</select></label>
            <label className="fld"><span>Certificate No. <i>*</i></span><input className="in code" maxLength={40} value={f.cert_no} onChange={e => setF({ ...f, cert_no: e.target.value })} /></label>
            <label className="fld"><span>Rate % <i>*</i></span><input className="in num" inputMode="decimal" value={f.rate} placeholder="0 for nil" onChange={e => setF({ ...f, rate: e.target.value })} /></label>
            <label className="fld"><span>Valid From <i>*</i></span><input className="in" type="date" value={f.valid_from} onChange={e => setF({ ...f, valid_from: e.target.value })} /></label>
            <label className="fld"><span>Valid To <i>*</i></span><input className="in" type="date" value={f.valid_to} onChange={e => setF({ ...f, valid_to: e.target.value })} /></label>
            <label className="fld"><span>Amount Covered ₹ <i>*</i></span><input className="in num" inputMode="decimal" value={f.limit_amount} onChange={e => setF({ ...f, limit_amount: e.target.value })} /></label></div>
            {ferr && <ul className="errs"><li>{ferr}</li></ul>}
            <div className="foot"><span className="note">Issued by the assessing officer under section 395 (applied for on Form 128).</span><span className="r"></span><button className="btn p" disabled={!P || !f.cert_no || f.rate === '' || !f.valid_to || !f.limit_amount} onClick={addCert}>Save</button></div></div>
          <datalist id="nm-tds-parties">{withPan.map(l => <option key={l.id} value={l.name} />)}</datalist></div>}
      </div></div>
  </div>;
}
