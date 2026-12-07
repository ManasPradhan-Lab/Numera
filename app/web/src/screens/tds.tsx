// TD01 TDS and TCS: what was deducted on bills (section 393) and collected on sales (section 394), each party's year
// against the limits, and lower or nil deduction certificates (section 395).
import { useMemo, useState } from 'react';
import { useLoad, send, ddmmyyyy, DateInput } from '../lib/ui';
import { usePeriod, PeriodBar, csv, plain, ExportMenu } from '../lib/report';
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
  const K = kind || 'tds';
  const { data: dep, reload: reDep } = useLoad<any>(tab === 'deposits' ? `/api/tds/deposits?kind=${K}` : null);
  const quarters = useMemo(() => { const fy = Number((p.from || today()).slice(0, 4)); return [[`${fy}-04`, 'Q1 Apr-Jun'], [`${fy}-07`, 'Q2 Jul-Sep'], [`${fy}-10`, 'Q3 Oct-Dec'], [`${fy + 1}-01`, 'Q4 Jan-Mar']]; }, [p.from]);
  const [qtr, setQtr] = useState(''); const Qs = qtr || quarters[0][0];
  const { data: st } = useLoad<any>(tab === 'statement' ? `/api/tds/statement?kind=${K}&quarter=${Qs}` : null);
  const { data: cf } = useLoad<any>(tab === 'statement' ? `/api/tds/certificates?kind=${K}&quarter=${Qs}` : null);
  const banks = useMemo(() => (ledgers || []).filter(l => ['Bank Accounts', 'Bank OD A/c'].includes(l.group_name)), [ledgers]);
  const [pay, setPay] = useState<any>(null);
  const doPay = async () => { try { const r = await send('POST', '/api/tds/challans', { kind: K, ...pay, interest: pay.interest === '' ? undefined : pay.interest }); toast(`${K.toUpperCase()} of ${pay.month} paid · ${r.voucher} · ₹${plain(r.tax + r.interest + r.fee)}`); setPay(null); reDep(); } catch (e: any) { toast(e.message); } };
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
      <div className="cd"><div className="tabs">{[['register', 'Register'], ['deposits', 'Deposits'], ['statement', 'Quarterly Statement'], ['limits', 'Party Limits'], ['certs', 'Lower Deduction Certificates']].map(([k, n], ti) => <button data-sn={'T' + (ti + 1)} key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div>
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
        {(tab === 'deposits' || tab === 'statement') && <div className="foot"><label className="rp-d"><span>Show</span><select className="in" value={K} onChange={e => setKind(e.target.value)}><option value="tds">TDS</option><option value="tcs">TCS</option></select></label>
          {tab === 'statement' && <label className="rp-d"><span>Quarter</span><select className="in" value={Qs} onChange={e => setQtr(e.target.value)}>{quarters.map(([k, n]) => <option key={k} value={k}>{n} {k.slice(0, 4)}</option>)}</select></label>}<span className="r"></span>
          {tab === 'statement' && st && <ExportMenu run={() => csv(`Form ${st.form} ${st.quarter}`, [['Challan BSR', 'Challan date', 'Challan No.', 'Party', 'PAN', 'Section', 'Code', 'Date', 'Amount', 'Rate %', 'Tax', 'Flag', 'Certificate'],
            ...st.rows.map((r: any) => { const ch = st.challans.find((x: any) => x.id === r.challan_id); return [ch?.bsr_code, ch?.paid_on, ch?.challan_no, r.party, r.pan, r.section, r.pay_code, r.date, r.amount_paid, r.rate, r.tax, r.flag, r.cert_no]; })])} />}</div>}
        {tab === 'deposits' && dep && <>
          <h3 className="sub">To Pay</h3>
          {dep.pending.length ? <div className="tw"><table className="rp"><thead><tr><th>Month</th><th className="num">Entries</th><th className="num">{K.toUpperCase()} ₹</th><th>Due</th><th className="num">Interest If Paid Today ₹</th><th></th></tr></thead>
            <tbody>{dep.pending.map((m: any) => <tr key={m.month} className={pay?.month === m.month ? 'on' : ''}><td>{m.month}</td><td className="num">{m.entries}</td><td className="num">{plain(m.tax)}</td>
              <td>{ddmmyyyy(m.due)} {m.overdue ? <span className="pill bad">Overdue</span> : <span className="pill ok">On time</span>}</td><td className="num">{plain(m.interest_today) || '0'}</td>
              <td><button className="btn t" onClick={() => setPay({ month: m.month, paid_on: today(), bank_ledger_id: banks[0]?.id || '', bsr_code: '', challan_no: '', interest: '', fee: '' })}>Record Payment</button></td></tr>)}</tbody></table></div>
            : <p className="note cd-pad">Nothing waiting to be paid.</p>}
          {pay && <div className="fg">
            <label className="fld"><span>Month</span><input className="in" value={pay.month} readOnly /></label>
            <label className="fld"><span>Paid From <i>*</i></span><select className="in" value={pay.bank_ledger_id} onChange={e => setPay({ ...pay, bank_ledger_id: e.target.value })}>{banks.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
            <label className="fld"><span>Date Paid <i>*</i></span><DateInput className="in" value={pay.paid_on} onChange={e => setPay({ ...pay, paid_on: e.target.value })} /></label>
            <label className="fld"><span>BSR Code <i>*</i></span><input className="in code" maxLength={7} inputMode="numeric" value={pay.bsr_code} onChange={e => setPay({ ...pay, bsr_code: e.target.value })} /></label>
            <label className="fld"><span>Challan Serial <i>*</i></span><input className="in code" maxLength={5} inputMode="numeric" value={pay.challan_no} onChange={e => setPay({ ...pay, challan_no: e.target.value })} /></label>
            <label className="fld"><span>Interest ₹</span><input className="in num" inputMode="decimal" placeholder="Worked out" value={pay.interest} onChange={e => setPay({ ...pay, interest: e.target.value })} /></label>
            <label className="fld"><span>Late Fee ₹</span><input className="in num" inputMode="decimal" value={pay.fee} onChange={e => setPay({ ...pay, fee: e.target.value })} /></label></div>}
          {pay && <div className="foot"><span className="note">Pay on the income tax portal first; the BSR code and serial are on the receipt. A payment voucher is posted from the bank. Late payment: interest {K === 'tds' ? '1.5%' : '1%'} a month or part from the date of {K === 'tds' ? 'deduction' : 'collection'}.</span><span className="r"></span><button className="btn" onClick={() => setPay(null)}>Cancel</button><button className="btn p" onClick={doPay}>Save Payment</button></div>}
          <h3 className="sub">Paid</h3>
          {dep.challans.length ? <div className="tw"><table className="rp"><thead><tr><th>Month</th><th>Paid On</th><th>BSR / Serial</th><th className="num">Tax ₹</th><th className="num">Interest ₹</th><th className="num">Fee ₹</th><th className="num">Entries</th><th>Voucher</th></tr></thead>
            <tbody>{dep.challans.map((ch: any) => <tr key={ch.id}><td>{ch.month}</td><td>{ddmmyyyy(ch.paid_on)}</td><td className="code">{ch.bsr_code} / {ch.challan_no}</td><td className="num">{plain(ch.tax)}</td><td className="num">{plain(ch.interest)}</td><td className="num">{plain(ch.fee)}</td><td className="num">{ch.entries}</td><td className="code">{ch.voucher}</td></tr>)}</tbody></table></div>
            : <p className="note cd-pad">No payments recorded.</p>}</>}
        {tab === 'statement' && st && <>
          <p className="note cd-pad">Form {st.form} ({K === 'tds' ? 'TDS on payments to residents, old 26Q' : 'TCS, old 27EQ'}) for {st.quarter}: due {ddmmyyyy(st.due)}. Deductor {st.deductor.name} · TAN {st.deductor.tan || 'not set'} · PAN {st.deductor.pan || 'not set'}. Use the CSV with the free return preparation utility (RPU) to make the file for upload.</p>
          {st.problems.length ? <ul className="errs">{st.problems.map((x: string) => <li key={x}>{x}</li>)}</ul> : <p className="cd-pad"><span className="pill ok">Ready to prepare</span></p>}
          <div className="rp-cards cd-pad"><div className="cd"><span>Amount paid or credited</span><b>₹{plain(st.totals.paid) || '0'}</b></div><div className="cd"><span>{K.toUpperCase()} on entries</span><b>₹{plain(st.totals.tax) || '0'}</b></div><div className="cd"><span>Paid to government</span><b>₹{plain(st.totals.deposited) || '0'}</b></div></div>
          {st.challans.length > 0 && <><h3 className="sub">Challans</h3><div className="tw"><table className="rp"><thead><tr><th>BSR / Serial</th><th>Paid On</th><th>Month</th><th className="num">Tax ₹</th><th className="num">Interest ₹</th><th className="num">Rows</th><th className="num">On Entries ₹</th></tr></thead>
            <tbody>{st.challans.map((ch: any) => <tr key={ch.id}><td className="code">{ch.bsr_code} / {ch.challan_no}</td><td>{ddmmyyyy(ch.paid_on)}</td><td>{ch.month}</td><td className="num">{plain(ch.tax)}</td><td className="num">{plain(ch.interest)}</td><td className="num">{ch.rows}</td><td className="num">{plain(ch.booked)}</td></tr>)}</tbody></table></div></>}
          <h3 className="sub">{K === 'tds' ? 'Deductees' : 'Collectees'}</h3>
          {st.rows.length ? <div className="tw"><table className="rp"><thead><tr><th>Party</th><th>Section and Code</th><th>Date</th><th className="num">Amount ₹</th><th className="num">Rate</th><th className="num">{K.toUpperCase()} ₹</th><th>Flag</th><th>Challan</th></tr></thead>
            <tbody>{st.rows.map((r: any) => { const ch = st.challans.find((x: any) => x.id === r.challan_id); return <tr key={r.id}><td>{r.party}<small className="code">{r.pan}</small></td><td>{r.section}<small>code {r.pay_code}</small></td><td>{ddmmyyyy(r.date)}</td>
              <td className="num">{plain(r.amount_paid)}</td><td className="num">{r.rate}%</td><td className="num">{plain(r.tax)}</td><td>{r.flag === 'A' ? <span className="pill info">A: lower certificate</span> : r.flag === 'C' ? <span className="pill bad">C: higher rate, no PAN</span> : ''}</td>
              <td>{ch ? <span className="code">{ch.bsr_code}/{ch.challan_no}</span> : <span className="pill warn">Not paid</span>}</td></tr>; })}</tbody></table></div> : <p className="note cd-pad">No entries in this quarter.</p>}
          {cf?.parties.length > 0 && <><h3 className="sub">Certificates (Form {cf.form}) by Party</h3><div className="tw"><table className="rp"><thead><tr><th>Party</th><th>PAN</th><th className="num">Amount ₹</th><th className="num">{K.toUpperCase()} ₹</th><th className="num">Entries</th></tr></thead>
            <tbody>{cf.parties.map((x: any) => <tr key={x.party + x.pan}><td>{x.party}</td><td className="code">{x.pan}</td><td className="num">{plain(x.paid)}</td><td className="num">{plain(x.tax)}</td><td className="num">{x.rows.length}</td></tr>)}</tbody></table></div>
            <p className="note cd-pad">The certificate itself is downloaded from TRACES after the statement is processed; these figures are for checking it and for telling each party what was {K === 'tds' ? 'deducted' : 'collected'}.</p></>}</>}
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
          <div className="cd"><h2 data-sn="1">Add Certificate</h2><div className="fg">
            <label className="fld fl w"><span>Party <i>*</i></span><input className="in" list="nm-tds-parties" value={f.party} onChange={e => setF({ ...f, party: e.target.value })} autoComplete="off" />{P && <small className="code">{P.pan}</small>}</label>
            <label className="fld fl w"><span>Nature <i>*</i></span><select className="in" value={f.nature} onChange={e => setF({ ...f, nature: e.target.value })}>{natures?.filter(n => n.kind === 'tds').map(n => <option key={n.key} value={n.key}>{n.name}</option>)}</select></label>
            <label className="fld"><span>Certificate No. <i>*</i></span><input className="in code" maxLength={40} value={f.cert_no} onChange={e => setF({ ...f, cert_no: e.target.value })} /></label>
            <label className="fld"><span>Rate % <i>*</i></span><input className="in num" inputMode="decimal" value={f.rate} placeholder="0 for nil" onChange={e => setF({ ...f, rate: e.target.value })} /></label>
            <label className="fld"><span>Valid From <i>*</i></span><DateInput className="in" value={f.valid_from} onChange={e => setF({ ...f, valid_from: e.target.value })} /></label>
            <label className="fld"><span>Valid To <i>*</i></span><DateInput className="in" value={f.valid_to} onChange={e => setF({ ...f, valid_to: e.target.value })} /></label>
            <label className="fld"><span>Amount Covered ₹ <i>*</i></span><input className="in num" inputMode="decimal" value={f.limit_amount} onChange={e => setF({ ...f, limit_amount: e.target.value })} /></label></div>
            {ferr && <ul className="errs"><li>{ferr}</li></ul>}
            <div className="foot"><span className="note">Issued by the assessing officer under section 395 (applied for on Form 128).</span><span className="r"></span><button className="btn p" disabled={!P || !f.cert_no || f.rate === '' || !f.valid_to || !f.limit_amount} onClick={addCert}>Save</button></div></div>
          <datalist id="nm-tds-parties">{withPan.map(l => <option key={l.id} value={l.name} />)}</datalist></div>}
      </div></div>
  </div>;
}
